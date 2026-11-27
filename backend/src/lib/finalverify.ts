import { parseDocument } from "htmlparser2";
import { indexFactsOnly } from "./productindex";
import type { AnyNode, Element } from "domhandler";
import type { DraftFile } from "@/db/schema";
import { htmlPages } from "./pagemanager";
import { contactCheck } from "./contactbind";
import { rawDataUris } from "./htmlfix";

/* The last check before a draft is saved, and the guard every AI pass has to survive. It asks what a visitor and the client would ask, not what a stylesheet
   would: is every requested page there, is the client's information on the site and correct, does every link and button lead somewhere real, is anything claimed
   that the client never said, and is every form connected to something. No AI, no tokens. A pass of the fixer or the reviewer is thrown away when it removes
   what was working (pages, forms, links, the client's facts, the brand colour, most of the text). */

export type Verdict = { id: string; group: "Content"; status: "ok" | "warn" | "fail"; label: string; detail: string };
type BriefLike = { name?: string; pages?: string[]; phone?: string; email?: string; address?: string; whatsapp?: string; social?: string; color?: string; about?: string; services?: string; features?: string[]; notes?: string; different?: string; limits?: string; pains?: string; audience?: string; goals?: string[] };

const isEl = (n: AnyNode): n is Element => n.type === "tag";
const walk = (ns: AnyNode[], f: (e: Element) => void) => { for (const n of ns) { if (!isEl(n)) continue; f(n); walk(n.children, f); } };
const textOf = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && !/^(script|style|svg|noscript)$/.test(n.name) ? n.children.map(textOf).join(" ") : "");
/** Text without the product mockups (windows, phones, floating cards): their figures are sample data, allowed only when the page says so. */
const textNoMockups = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && !/^(script|style|svg|noscript)$/.test(n.name) && !/\bui-(window|phone|float|sample)\b/.test(n.attribs.class ?? "") ? n.children.map(textNoMockups).join(" ") : "");
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const digits = (s: string) => s.replace(/\D/g, "");
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-");
const list = (a: string[], n = 4) => a.slice(0, n).join(", ") + (a.length > n ? ` and ${a.length - n} more` : "");

function pageInfo(files: DraftFile[]) {
  return htmlPages(files).map((f) => {
    const doc = parseDocument(f.content); const forms: { action: string }[] = []; const links: string[] = []; let buttons = 0, idle = 0; const quotes: string[] = [];
    walk(doc.children, (e) => {
      if (e.name === "form") forms.push({ action: (e.attribs.action ?? "").trim() });
      if (e.name === "a" && e.attribs.href !== undefined) links.push(e.attribs.href.trim());
      if (e.name === "blockquote" || /testimonial|review|quote/i.test(e.attribs.class ?? "")) quotes.push(flat(textOf(e)).slice(0, 80));
      if (e.name === "button") {
        buttons++; let inForm = false; for (let p = e.parent as Element | null; p; p = p.parent as Element | null) if (p.name === "form") inForm = true;
        const wired = inForm || e.attribs.onclick || e.attribs["aria-controls"] || e.attribs["aria-expanded"] || e.attribs.id || Object.keys(e.attribs).some((k) => k.startsWith("data-"));
        if (!wired) idle++;
      }
    });
    const body = parseDocument(f.content).children; let text = "", claimText = "";
    // figures inside a product mockup are sample data: exempt only when the page says "Sample data" in a .ui-sample note, otherwise they are checked like any other claim
    const labelled = /class="[^"]*\bui-sample\b/.test(f.content);
    walk(body, (e) => { if (e.name === "body") { text = flat(textOf(e)); claimText = labelled ? flat(textNoMockups(e)) : text; } });
    return { path: f.path, text, claimText, forms, links, buttons, idle, quotes, html: f.content };
  });
}

/** Everything the client supplied, as one lower-case text: a claim on the site must be traceable to it. */
const sourceText = (b: BriefLike, extra = "") => [b.name, b.about, b.services, ...(b.features ?? []), b.notes, b.different, b.limits, b.pains, b.audience, ...(b.goals ?? []), b.phone, b.email, b.address, b.whatsapp, b.social, extra].filter(Boolean).join(" \n ").toLowerCase();

const CLAIM_WORDS = /award[- ]winning|#1\b|number one|best[- ]in[- ]class|world[- ]class|trusted by|top[- ]rated|industry[- ]leading|market[- ]leading|100% (?:guarantee|satisfaction)|money[- ]back/i;
const NUMBER_CLAIMS = /(?:[$£€]\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:%|\+|(?:k|m|years?|members|clients|customers|projects|awards|countries|people|families|visitors|users|downloads|reviews)\b)|\b(?:since|est\.?|founded in)\s+(?:19|20)\d{2}\b)/gi;

export function finalVerify(files: DraftFile[], brief: BriefLike, o: { existingText?: string } = {}): Verdict[] {
  const out: Verdict[] = []; const add = (id: string, status: Verdict["status"], label: string, detail: string) => out.push({ id: `verify-${id}`, group: "Content", status, label, detail });
  const pages = pageInfo(files); const all = pages.map((p) => p.text).join(" \n ").toLowerCase(); const allHtml = pages.map((p) => p.html).join("\n").toLowerCase();

  // markup a regular expression cannot read (a raw < or > inside an inline address leaks onto the page as text)
  const raw = rawDataUris(files);
  add("markup", raw.length ? "fail" : "ok", "Page markup is clean", raw.length ? `Raw < or > inside an inline address on ${list(raw)}; it can show up as stray text on the page. Use a file or URL-encode it.` : "No inline address holds raw < or >.");

  // every requested page is present
  const wanted = (brief.pages ?? []).filter(Boolean);
  const missing = wanted.filter((n, i) => !pages.some((p) => (i === 0 && /(^|\/)index\.html?$/i.test(p.path)) || slug(p.path.replace(/\.html?$/i, "")) === slug(n) || p.path.toLowerCase().replace(/\.html?$/, "").includes(slug(n)) || (/<title[^>]*>([^<]*)/i.exec(p.html)?.[1] ?? "").toLowerCase().includes(n.toLowerCase())));
  if (wanted.length) add("pages", missing.length ? "fail" : "ok", "Every requested page exists", missing.length ? `Missing: ${list(missing)}. Add them from the Pages tab.` : `All ${wanted.length} requested pages are present.`);

  // the business and its contact details
  if (brief.name) add("name", all.includes(brief.name.toLowerCase()) ? "ok" : "warn", "The business name is on the site", all.includes(brief.name.toLowerCase()) ? "The name appears on the pages." : `“${brief.name}” does not appear in the visible text.`);
  const gone: string[] = [];
  if (brief.phone && digits(brief.phone).length >= 6 && !digits(allHtml).includes(digits(brief.phone))) gone.push("phone");
  if (brief.email && !allHtml.includes(brief.email.toLowerCase())) gone.push("email");
  if (brief.address && brief.address.length > 8 && !all.includes(flat(brief.address).toLowerCase().split(",")[0])) gone.push("address");
  if (brief.phone || brief.email || brief.address) add("contacts-present", gone.length ? "warn" : "ok", "The client's contact details are on the site", gone.length ? `Given by the client but not found on the site: ${gone.join(", ")}.` : "Every contact detail the client gave is on the site.");
  const cc = contactCheck(files, brief as never); add("contacts-correct", cc.status, "No contact detail belongs to someone else", cc.detail);

  // links and buttons lead somewhere real
  const dead = pages.flatMap((p) => p.links.filter((h) => h === "" || h === "#" || /^javascript:/i.test(h)).map(() => p.path));
  add("links", dead.length ? "fail" : "ok", "Every link leads somewhere", dead.length ? `${dead.length} link(s) go nowhere (${list([...new Set(dead)], 3)}).` : "No empty or script-only links.");
  const idle = pages.reduce((n, p) => n + p.idle, 0);
  add("buttons", idle ? "warn" : "ok", "Buttons are connected to something", idle ? `${idle} button(s) have no form, script hook or target, so they may do nothing.` : "Every button sits in a form or has something attached to it.");

  // forms are connected to a real destination
  const js = files.filter((f) => !f.b64 && /\.js$/i.test(f.path) && !/vendor\//.test(f.path)).map((f) => f.content).join("\n");
  const scripted = /\bfetch\s*\(|XMLHttpRequest|mailto:/.test(js);
  const loose = pages.flatMap((p) => p.forms.filter((f) => !/^(mailto:|https?:\/\/|\/)/i.test(f.action)).map(() => p.path));
  if (pages.some((p) => p.forms.length)) add("forms", loose.length && !scripted ? "warn" : "ok", "Forms are connected", loose.length && !scripted ? `${loose.length} form(s) (${list([...new Set(loose)], 3)}) submit to nowhere: no address, no mailto and no script. Visitors would think a message was sent when it was not. Connect a form service or replace the form with the client's email and phone.` : "Every form has a destination or a script that handles it.");

  // nothing claimed that the client never said
  // a product index's SAMPLE DATA section holds values for mock-ups only: they are not facts the page may state in its own words
  const src = sourceText(brief, indexFactsOnly(o.existingText ?? ""));
  const srcDigits = digits(src);
  const claims = new Set<string>();
  for (const p of pages) {
    for (const m of p.claimText.matchAll(NUMBER_CLAIMS)) { const d = digits(m[0]); if (d && !srcDigits.includes(d) && !src.includes(m[0].toLowerCase())) claims.add(m[0].trim()); }
    for (const m of p.claimText.matchAll(new RegExp(CLAIM_WORDS.source, "gi"))) if (!src.includes(m[0].toLowerCase())) claims.add(m[0].trim());
  }
  const fakeQuotes = pages.flatMap((p) => p.quotes).filter((q) => q.length > 20 && !src.includes(q.slice(0, 25).toLowerCase()));
  const sus = [...claims, ...fakeQuotes.map((q) => `a quote (“${q.slice(0, 30)}…”)`)];
  add("claims", sus.length ? "warn" : "ok", "Nothing is claimed that the client did not say", sus.length ? `Not found in what the client gave: ${list(sus, 6)}. Remove them or ask the client.` : "No number, price, year, superlative or quotation without a source.");
  return out;
}

/** Did an AI pass keep what was working? Returns the problems; an empty list means it is safe to keep the pass. */
export function preserved(before: DraftFile[], after: DraftFile[], brief: BriefLike): string[] {
  const a = pageInfo(before), b = pageInfo(after); const problems: string[] = [];
  const lost = a.filter((p) => !b.some((q) => q.path === p.path)).map((p) => p.path);
  if (lost.length) problems.push(`removed page(s): ${list(lost)}`);
  const sum = (x: ReturnType<typeof pageInfo>, f: (p: ReturnType<typeof pageInfo>[number]) => number) => x.reduce((n, p) => n + f(p), 0);
  if (sum(b, (p) => p.forms.length) < sum(a, (p) => p.forms.length)) problems.push("removed a form");
  const nav = (x: ReturnType<typeof pageInfo>) => new Set(x.flatMap((p) => p.links.filter((h) => h && !h.startsWith("#") && !/^(https?:|mailto:|tel:)/i.test(h)))).size;
  if (nav(b) < nav(a)) problems.push("removed links to pages");
  const ta = sum(a, (p) => p.text.length), tb = sum(b, (p) => p.text.length);
  if (ta > 400 && tb < ta * 0.7) problems.push(`removed ${Math.round((1 - tb / ta) * 100)}% of the visible text`);
  const hb = b.map((p) => p.html).join("\n").toLowerCase(), ha = a.map((p) => p.html).join("\n").toLowerCase();
  const keep = (label: string, needle: string) => { if (needle && ha.includes(needle) && !hb.includes(needle)) problems.push(`removed the client's ${label}`); };
  if (brief.email) keep("email", brief.email.toLowerCase());
  if (brief.name) keep("name", brief.name.toLowerCase());
  if (brief.phone && digits(brief.phone).length >= 6 && digits(ha).includes(digits(brief.phone)) && !digits(hb).includes(digits(brief.phone))) problems.push("removed the client's phone number");
  const cssOf = (fs: DraftFile[]) => fs.filter((f) => !f.b64 && /\.css$/i.test(f.path)).map((f) => f.content).join("\n").toLowerCase() + ha;
  if (brief.color && /^#[0-9a-f]{6}$/i.test(brief.color)) { const c = brief.color.toLowerCase(); if (cssOf(before).includes(c) && !(after.filter((f) => !f.b64 && /\.css$/i.test(f.path)).map((f) => f.content).join("\n").toLowerCase() + hb).includes(c)) problems.push("removed the brand colour"); }
  return problems;
}
