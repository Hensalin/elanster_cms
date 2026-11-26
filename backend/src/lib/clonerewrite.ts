import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { z } from "zod";
import type { DraftFile } from "@/db/schema";
import { askAI } from "./ai";
import type { briefSchema } from "./aibrief";
import { ANTI_SLOP, COPY, PAIN_POINTS, SEO_PERF, TYPOGRAPHY } from "./skills";
import { applyDraftEdits, draftFields } from "./draftfields";
import { imageSlots, replaceImage } from "./draftassets";
import { addMotion, brandSwap, relinkDead, removeInventedStats, tidyMenu } from "./clonebrand";
import { bindContacts } from "./contactbind";
import { enforceBrand } from "./brand";
import { findStockPhotos } from "./stockphotos";
import { photoQueries, siteTypeOf } from "./prompts";
import { forKind, painFor } from "./universal";
import { deletePage, duplicatePage, homePath, listPages, relabelMenu, reorderPages, setMenu, setStatus, slugFrom, slugOf, updatePage } from "./pagemanager";

/* "Copy the whole website, then make it mine": a reference's demo has been copied into a draft (refclone.ts); this swaps its content for the client's.
   - Every piece of text goes to the AI in a few batches (one call per ~200 texts, the fixed instructions are cached) and comes back as new words for the
     same place, written from the client's own facts. Only text the editor already knows about is replaced, so layout, structure and scripts stay exactly as copied.
   - Photographs: the client's own pictures replace the first ones; every other picture stays as copied so the site is complete (the client is told to swap them before publishing). Before, a plain tinted frame of the same
     shape (never the creator's photograph). Icons and drawings are left as copied; they can be replaced one by one in the editor.
   - The copy is made safe for phones: a viewport tag on every page and rules that keep pictures and tables inside the screen. The creator's own
     breakpoints are kept; a copy that has none is reported so the client knows. */

type Brief = z.infer<typeof briefSchema>;
export type Upload = { name: string; type: "image/png" | "image/jpeg" | "image/webp"; b64: string };
export type RewriteReport = { texts: number; changedTexts: number; batches: number; pictures: number; placeholders: number; mediaQueries: number; notes: string[] };

const SYSTEM = `You rewrite the text of a copied website so it belongs to one specific church, keeping the layout exactly as it is. Reply with ONE JSON object and nothing else: {"<key>": "<new text>", ...} with every key you were given.
Rules:
- Each text keeps its job (heading, button, paragraph, menu word, footer line) and roughly its length (within about 25%), so the layout does not break.
- Use only facts from the client's brief. The copied website's own names, places, people, prices, dates, numbers, addresses, phone numbers and claims must NOT survive: replace them with the client's facts, or with plain wording that needs no fact. Never invent statistics, quotes, names, times or addresses.
- A menu word or button stays short (1-3 words for menu items, a verb plus what the visitor gets for buttons). The same page name is written the same way everywhere it appears.
- Keep any key you cannot improve (a symbol, a year in a copyright line becomes the current year) as is. No HTML, no markdown, no quotation marks around the text.
- Think like a church communications writer before you write: who they are and how they sound, what a first-time visitor worries about, which facts are true and specific, and which are missing (never invent a missing one; write the text without it).
- Never repeat wording: no two items, cards, rows or headings share a sentence, an opening phrase or the same rhythm. Write each from its own heading or role.
- Place content the way a church site needs it: the church name, town and one hard fact (a service time) with one main action first; service times and address the same everywhere they appear; contact and directions easy to find; giving only if the brief gives a method; people only if named.
- Write in the brief's language and use its time, date, phone and address formats. Service times, the address and the phone are written exactly the same wherever they appear. A copyright line carries the current year and the client's name.
- A page is called the same thing in the menu, its heading, its buttons and the footer. A person is named only if the brief names them; a quote, award, rating or count is used only if the brief supplies it.
- Where a text mentions a number of people, years, events or anything countable that the brief does not give, write it without the number.
${COPY}
${PAIN_POINTS}
${ANTI_SLOP}
${SEO_PERF}
${TYPOGRAPHY}`;

/* The rules above were written for churches. A church gets them exactly; any other client gets the same rules for its own kind of business
   (the church lines swapped, the remaining church words made neutral, the generic pain-point skill). */
const isChurch = (kind: string | undefined) => siteTypeOf(kind).id === "church";
const what = (kind: string | undefined) => (kind ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || "business";
export function rewriteSystem(kind: string | undefined, base = SYSTEM): string {
  if (isChurch(kind)) return base;
  const t = siteTypeOf(kind);
  const s = base
    .replace("one specific church", `one specific client (${what(kind)})`)
    .replace(/- Think like a church communications writer before you write: who they are and how they sound, what a first-time visitor worries about,/, `- Think like a communications writer for a ${what(kind)} before you write: who they are and how they sound, what a first-time customer worries about,`)
    .replace(/- Place content the way a church site needs it:[^\n]*/, `- Place content the way a ${t.id} site needs it: the client's name, what they offer and one hard fact from the brief (a price, a time or a place) with one main action first. Sections this kind of site usually has: ${t.sections}. Use a section only where the brief gives its facts. Contact details easy to find; people only if named.`)
    .replace("Service times, the address and the phone are written exactly the same", "Opening hours, prices, the address and the phone are written exactly the same")
    .replace(PAIN_POINTS, painFor(kind, PAIN_POINTS));
  return forKind(s, kind);
}
export function attrSystem(kind: string | undefined): string {
  if (isChurch(kind)) return ATTR_SYSTEM;
  return ATTR_SYSTEM.replace("for ONE specific church", `for ONE specific client (${what(kind)})`).replace("own building, people or pastor", "own premises, people, staff or customers");
}
/** What the progress line calls the client ("your church", "your project management tool"). */
export const yourKind = (kind: string | undefined) => (isChurch(kind) ? "your church" : `your ${what(kind).replace(/\b(saas|website|site)\b/gi, "").replace(/\s+/g, " ").trim().toLowerCase() || "site"}`);

const clean = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
function parseJson(text: string): Record<string, string> {
  const a = text.indexOf("{"), e = text.lastIndexOf("}");
  if (a >= 0 && e > a) { try { const j = JSON.parse(text.slice(a, e + 1)) as Record<string, unknown>; const out: Record<string, string> = {}; for (const [k, v] of Object.entries(j)) if (typeof v === "string") out[k] = clean(v); if (Object.keys(out).length) return out; } catch { /* salvage below */ } }
  // a reply that stopped half way (output limit) or has a stray character: take every complete pair
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/"([^"\\\n]{3,80})"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) { try { out[m[1]] = clean(JSON.parse(`"${m[2]}"`) as string); } catch { out[m[1]] = clean(m[2]); } }
  return out;
}
export const facts = (b: Brief, existing: string) => [
  `Name: ${b.name}`, `Kind: ${b.kind}`, `About: ${b.about}`, b.audience && `For: ${b.audience}`, b.services && `What they offer / do: ${b.services}`, b.pains && `Visitors' worries: ${b.pains}`, b.different && `What is different: ${b.different}`,
  b.limits && `Limits: ${b.limits}`, `Voice: ${b.tone}`, b.language && `Language: ${b.language}`, b.address && `Address: ${b.address}`, b.phone && `Phone: ${b.phone}`, b.email && `Email: ${b.email}`,
  b.pages?.length && `Pages the client wants (name the menu and page headings after these): ${b.pages.join(", ")}`, b.goals?.length && `Goals of the site: ${b.goals.join(", ")}`, b.features?.length && `Features they want: ${b.features.join(", ")}`, b.social && `Social links: ${b.social}`,
  b.notes && `Notes: ${b.notes}`, existing.trim() && `Existing content from the client:\n${existing.trim().slice(0, 3000)}`,
].filter(Boolean).join("\n");

/** The texts worth rewriting, each with its place (so the AI can tell a menu word from a paragraph). */
export function rewritable(files: DraftFile[]): { key: string; tag: string; text: string; page: string }[] {
  const f = draftFields(files); const seen = new Set<string>(); const out: { key: string; tag: string; text: string; page: string }[] = []; const pageOf = new Map(f.files.flatMap((p) => p.fields.map((x) => [x.key, p.path] as const)));
  for (const x of [...f.global, ...f.files.flatMap((p) => p.fields)]) {
    if (seen.has(x.key) || x.text.length < 2 || x.text.length > 700 || !/\p{L}/u.test(x.text) || /^[\w./%-]+\.(svg|png|jpe?g|webp|gif|avif|ico|css|js|html?|pdf)$/i.test(x.text.trim()) || /^(https?:)?\/\//i.test(x.text.trim())) continue;
    seen.add(x.key); out.push({ key: x.key, tag: x.tag, text: x.text, page: pageOf.get(x.key) ?? "every page" });
  }
  return out;
}


// The pages of the copy follow the client's pages: each page the client wants is built on the reference page that suits it best (its layout and styles stay as copied),
// reference pages nobody needs are removed, and the menu and page order follow the client's list. Pictures are never touched here.
const PLAN_SYSTEM = `You match a client's wanted pages to the pages of a copied website. Reply with ONE JSON object and nothing else: {"pages":[{"name":"<client's page name>","from":"<file of the copied page whose layout suits it best>"}]}.
Rules: the first entry is the client's home page and uses the copied home page. Every wanted page gets exactly one entry, in the client's order. Two wanted pages may share the same "from" file when no other page fits. Prefer a page whose title or heading names the same thing; otherwise choose an inner page with a simple layout over the home page. Use only files from the list.`;
async function planPages(files: DraftFile[], wanted: string[], notes: string[]): Promise<{ files: DraftFile[]; source: unknown }> {
  let cur = files; let src: unknown = {};
  const list = listPages(cur, src); const home = homePath(cur); const names = [...new Set(wanted.map((w) => w.trim()).filter(Boolean))].slice(0, 12);
  if (!names.length || list.length < 1) return { files: cur, source: src };
  const user = `WANTED PAGES (in order): ${names.join(", ")}\n\nCOPIED PAGES:\n${list.map((p) => JSON.stringify({ file: p.path, title: p.title, heading: p.h1, sections: p.sections, inMenu: p.inNav })).join("\n")}\n\nReturn the JSON now.`;
  let plan: { name: string; from: string }[] = [];
  try {
    const r = await askAI({ system: PLAN_SYSTEM, messages: [{ role: "user", content: user }], maxTokens: 2000, timeoutMs: 60_000, tier: "small" });
    const j = JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1)) as { pages?: { name?: unknown; from?: unknown }[] };
    plan = (j.pages ?? []).filter((x): x is { name: string; from: string } => typeof x.name === "string" && typeof x.from === "string" && list.some((p) => p.path === x.from)).slice(0, 12);
  } catch { notes.push("The pages could not be matched to yours automatically, so the reference's own pages were kept. Use the Pages tab to add, rename or remove pages."); return { files: cur, source: src }; }
  if (!plan.length) return { files: cur, source: src };
  plan[0] = { name: plan[0].name, from: home };
  const used = new Set<string>(); const order: string[] = []; const known = new Set(list.map((p) => p.path));
  for (let i = 0; i < plan.length; i++) {
    const { name, from } = plan[i]; const label = name.trim().slice(0, 40); if (label.length < 2) continue;
    if (i === 0) { used.add(home); order.push(home); cur = relabelMenu(cur, home, label); continue; }
    let path = from;
    if (used.has(from)) { const d = duplicatePage(cur, src, from); if (!d.ok) continue; cur = d.files; src = d.source; path = d.path!; const s = setStatus(cur, src, path, "published"); if (s.ok) src = s.source; const m = setMenu(cur, src, path, true, label); if (m.ok) cur = m.files; }
    used.add(path); known.add(path);
    const u = updatePage(cur, src, { path, title: label, slug: slugFrom(label) === slugOf(path) ? undefined : uniqueFor(cur, label), navLabel: label });
    if (u.ok) { cur = u.files; src = u.source; path = u.path ?? path; } order.push(path);
  }
  for (const p of listPages(cur, src)) if (!p.home && !order.includes(p.path) && !used.has(p.path)) { const d = deletePage(cur, src, p.path, "home"); if (d.ok) { cur = d.files; src = d.source; } }
  const ro = reorderPages(cur, src, order); if (ro.ok) { cur = ro.files; src = ro.source; }
  notes.push(`Pages: ${order.length} page(s) built on the reference's layouts to match your list.`);
  return { files: cur, source: src };
}
const uniqueFor = (files: DraftFile[], label: string) => { const base = slugFrom(label); let s = base, n = 2; const have = new Set(files.map((f) => f.path)); while (have.has(`${s}.html`) || s === "404") s = `${base}-${n++}`; return s; };

const CHECK_SYSTEM = SYSTEM.replace("You rewrite the text of a copied website so it belongs to one specific church, keeping the layout exactly as it is.", "You CHECK the text of a website that was already written for one specific church, keeping the layout exactly as it is. Change a text only when it does not fit the client's brief: a fact that is not in the brief, a name, place, number or claim that belongs to someone else, a placeholder, or a break of the writing rules below. Every text that already fits must be returned exactly as it is.");

const VARY_SYSTEM = `A website was rewritten for one client, but several cards or list items on one page ended up with the SAME sentence. Write a DIFFERENT sentence for each item. Reply with ONE JSON object and nothing else: {"<id>": "<new sentence>", ...} with every id.
Rules: each sentence is 8 to 22 words, specific to its own heading (the heading is given), plain and concrete, in the client's voice. Use only facts from the client's brief; where the heading gives no clue about the details, say something true and general about that item that invents no time, place, name, number or claim. Never reuse a sentence, and never use stock phrases (journey, vibrant, welcome to, etc.).`;

/** Cards and list items that share one identical sentence (a template repeats its filler text) each get their own, written from their own heading. Positions are edited one by one,
    because the text editor treats identical texts as one text. */
export async function varyRepeats(files: DraftFile[], brief: Brief, existing = ""): Promise<{ files: DraftFile[]; varied: number }> {
  type Hit = { id: string; file: string; start: number; end: number; text: string; heading: string };
  const hits: Hit[] = [];
  for (const f of files) {
    if (f.b64 || !/\.html?$/i.test(f.path)) continue;
    const doc = parseDocument(f.content, { withStartIndices: true, withEndIndices: true }); const nodes: { start: number; end: number; text: string; heading: string }[] = []; let heading = "";
    const walk = (n: AnyNode) => {
      if (n.type === "text") { const t = (n as unknown as { data: string }).data; const p = n as unknown as { startIndex: number | null; endIndex: number | null }; const clean = t.replace(/\s+/g, " ").trim(); if (p.startIndex != null && p.endIndex != null && clean.length >= 25) nodes.push({ start: p.startIndex, end: p.endIndex + 1, text: clean, heading }); return; }
      if (n.type !== "tag" && n.type !== "script" && n.type !== "style") return;
      const el = n as Element; if (/^(script|style|svg|noscript|template)$/.test(el.name)) return;
      if (/^h[1-6]$/.test(el.name)) heading = el.children.map((c) => (c.type === "text" ? (c as unknown as { data: string }).data : "")).join(" ").replace(/\s+/g, " ").trim();
      el.children.forEach(walk);
    };
    doc.children.forEach(walk);
    const by = new Map<string, typeof nodes>(); for (const nd of nodes) by.set(nd.text.toLowerCase(), [...(by.get(nd.text.toLowerCase()) ?? []), nd]);
    for (const group of by.values()) if (group.length >= 3) for (const nd of group) hits.push({ id: `${hits.length + 1}`, file: f.path, ...nd });
  }
  if (!hits.length) return { files, varied: 0 };
  const batch = hits.slice(0, 120);
  const user = `CLIENT BRIEF\n${facts(brief, existing)}\n\nITEMS (id, page, heading of the item, the repeated sentence):\n${batch.map((h) => JSON.stringify({ id: h.id, page: h.file, heading: h.heading || "(none)", text: h.text })).join("\n")}\n\nReturn the JSON object now.`;
  const r = await askAI({ system: VARY_SYSTEM, messages: [{ role: "user", content: user }], maxTokens: 8000, timeoutMs: 120_000, tier: "small" });
  const got = parseJson(r.text); let varied = 0; const next = new Map(files.map((f) => [f.path, f.content] as const));
  for (const file of new Set(batch.map((h) => h.file))) {
    let html = next.get(file)!;
    for (const h of batch.filter((x) => x.file === file).sort((a, b) => b.start - a.start)) {
      const text = got[h.id]; if (!text || text.length > 300 || text.toLowerCase() === h.text.toLowerCase()) continue;
      const seg = html.slice(h.start, h.end); const lead = /^\s*/.exec(seg)![0]; const tail = /\s*$/.exec(seg)![0];
      html = html.slice(0, h.start) + lead + text.replace(/&/g, "&amp;").replace(/</g, "&lt;") + tail + html.slice(h.end); varied++;
    }
    next.set(file, html);
  }
  return { files: files.map((f) => (next.get(f.path) !== f.content && next.has(f.path) ? { ...f, content: next.get(f.path)! } : f)), varied };
}

const ATTR_SYSTEM = `The texts below are NOT shown on the page as words: they are picture descriptions (alt), tooltips (title), accessible names (aria-label), form placeholders and button labels of a website copied from a reference. Rewrite each for ONE specific church. Reply with ONE JSON object and nothing else: {"<id>": "<new text>", ...} with every id.
Rules: keep each text's job and about its length. A picture description says what such a picture shows in plain words and never claims it shows the client's own building, people or pastor unless the brief says so. A placeholder or label keeps its job ("Your name", "Your email", "Send message"). An accessible name says what the control does. Never mention the reference, its creator or its brand; use only facts from the client's brief; invent nothing.`;

/** Picture descriptions, tooltips, accessible names, placeholders and button labels are text too: they are rewritten for the client in one small AI call, and replaced exactly where they stand. */
export async function rewriteAttributes(files: DraftFile[], brief: Brief, existing = ""): Promise<{ files: DraftFile[]; changed: number }> {
  const RE = /(\s)(alt|title|aria-label|placeholder)(\s*=\s*)"([^"<>]{3,160})"/gi; const VAL = /(<input\b[^>]*\btype=["'](?:submit|button)["'][^>]*\bvalue=)"([^"<>]{2,60})"/gi;
  const seen = new Map<string, { id: string; attr: string; text: string }>(); let n = 0;
  const skip = (t: string) => !/\p{L}{3}/u.test(t) || /^[\w./%-]+\.(svg|png|jpe?g|webp|gif|avif|ico|css|js|html?)$/i.test(t.trim()) || /^(https?:)?\/\//i.test(t.trim());
  for (const f of files) { if (f.b64 || !/\.html?$/i.test(f.path)) continue; for (const m of f.content.matchAll(RE)) { const k = `${m[2].toLowerCase()}|${m[4]}`; if (!skip(m[4]) && !seen.has(k)) seen.set(k, { id: String(++n), attr: m[2].toLowerCase(), text: m[4] }); } for (const m of f.content.matchAll(VAL)) { const k = `value|${m[2]}`; if (!skip(m[2]) && !seen.has(k)) seen.set(k, { id: String(++n), attr: "value", text: m[2] }); } }
  const items = [...seen.values()].slice(0, 160); if (!items.length) return { files, changed: 0 };
  const user = `CLIENT BRIEF\n${facts(brief, existing)}\n\nTEXTS (id, kind, text):\n${items.map((x) => JSON.stringify({ id: x.id, kind: x.attr, text: x.text })).join("\n")}\n\nReturn the JSON object now.`;
  const r = await askAI({ system: attrSystem(brief.kind), messages: [{ role: "user", content: user }], maxTokens: 8000, timeoutMs: 120_000, tier: "small" }); const got = parseJson(r.text);
  const map = new Map(items.filter((x) => got[x.id] && got[x.id].length <= 200 && got[x.id] !== x.text).map((x) => [`${x.attr}|${x.text}`, got[x.id].replace(/"/g, "&quot;").replace(/</g, "&lt;")] as const)); let changed = 0;
  const out = files.map((f) => { if (f.b64 || !/\.html?$/i.test(f.path)) return f; const html = f.content.replace(RE, (m, sp: string, a: string, eq: string, v: string) => { const t = map.get(`${a.toLowerCase()}|${v}`); if (!t) return m; changed++; return `${sp}${a}${eq}"${t}"`; }).replace(VAL, (m, pre: string, v: string) => { const t = map.get(`value|${v}`); if (!t) return m; changed++; return `${pre}"${t}"`; }); return html === f.content ? f : { ...f, content: html }; });
  return { files: out, changed };
}

/** Rewrites (or, with mode "check", only corrects) every text of the site from the client's brief. One AI call per ~200 texts; nothing but the words changes. */
export async function rewriteTexts(files: DraftFile[], brief: Brief, o: { existing?: string; ai?: boolean; mode?: "rewrite" | "check" } = {}): Promise<{ files: DraftFile[]; texts: number; changed: number; batches: number; notes: string[] }> {
  const out = { files, texts: 0, changed: 0, batches: 0, notes: [] as string[] };
  const items = rewritable(files).slice(0, 600); out.texts = items.length;
  if (o.ai === false || !items.length) return out;
  const BATCH = 60; const values: Record<string, string> = {}; const factText = facts(brief, o.existing ?? "");
  const ask = async (part: typeof items, depth = 0): Promise<void> => {
    out.batches++;
    const user = `CLIENT BRIEF\n${factText}\n\nTEXTS TO ${o.mode === "check" ? "CHECK" : "REWRITE"} (key, page, role, current text):\n${part.map((x) => JSON.stringify({ k: x.key, page: x.page, role: x.tag, text: x.text })).join("\n")}\n\nReturn the JSON object now.`;
    let got: Record<string, string> = {};
    try { const r = await askAI({ system: rewriteSystem(brief.kind, o.mode === "check" ? CHECK_SYSTEM : SYSTEM), messages: [{ role: "user", content: user }], maxTokens: 12000, timeoutMs: 150_000 }); got = parseJson(r.text); }
    catch (e) { if (depth >= 2) { out.notes.push(`Part of the texts could not be rewritten (${(e as Error).message.slice(0, 80)}).`); return; } }
    const keys = new Set(part.map((x) => x.key)); let hit = 0;
    for (const [k, v] of Object.entries(got)) if (keys.has(k) && v && v.length <= 900) { values[k] = v; hit++; }
    if (hit < part.length * 0.5 && part.length > 8 && depth < 2) { const mid = Math.ceil(part.length / 2); const rest = part.filter((x) => !values[x.key]); const half = Math.ceil(rest.length / 2); await ask(rest.slice(0, half), depth + 1); await ask(rest.slice(half), depth + 1); void mid; }
  };
  const batches: (typeof items)[] = []; for (let i = 0; i < items.length; i += BATCH) batches.push(items.slice(i, i + BATCH));
  for (let i = 0; i < batches.length; i += 3) await Promise.all(batches.slice(i, i + 3).map((b) => ask(b)));   // three at a time
  const changed = items.filter((x) => values[x.key] && values[x.key] !== x.text);
  if (changed.length) { const r = applyDraftEdits(files, Object.fromEntries(changed.map((x) => [x.key, values[x.key]]))); out.files = r.files; out.changed = r.changed; }
  if (o.mode !== "check" && out.changed < items.length * 0.5) out.notes.push(`Only ${out.changed} of ${items.length} texts were rewritten. Check the pages and use the AI box on any part that still reads like the original.`);
  return out;
}

/** Makes a copy safe for phones: a viewport tag on every page and rules that keep pictures, tables and code inside the screen. The reference's own breakpoints are kept and counted. */
export function makeResponsive(files: DraftFile[]): { files: DraftFile[]; mediaQueries: number; notes: string[] } {
  let cur = files; const report = { mediaQueries: 0, notes: [] as string[] };
  const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  cur = cur.map((f) => (!f.b64 && /\.html?$/i.test(f.path) && !/<meta[^>]+name=["']viewport["']/i.test(f.content) ? { ...f, content: /<head[^>]*>/i.test(f.content) ? f.content.replace(/<head([^>]*)>/i, `<head$1>\n  ${VIEWPORT}`) : f.content } : f));
  const css = cur.filter((f) => !f.b64 && /\.css$/i.test(f.path)); report.mediaQueries = css.reduce((n, f) => n + (f.content.match(/@media[^{]*\b(max|min)-width/gi)?.length ?? 0), 0);
  const SAFE = "/* keeps the copied layout inside small screens */\nimg,video,iframe,svg{max-width:100%}\nimg,video{height:auto}\ntable{display:block;max-width:100%;overflow-x:auto}\npre,code{overflow-x:auto;max-width:100%}\nhtml{-webkit-text-size-adjust:100%}\n";
  const main = css[0]; if (main && !main.content.includes("keeps the copied layout inside small screens")) cur = cur.map((f) => (f === main ? { ...f, content: main.content + (main.content.endsWith("\n") ? "" : "\n") + SAFE } : f));
  if (css.length && !report.mediaQueries) report.notes.push("This reference has no phone-size layout rules of its own, so it may look cramped on a phone. Check the preview at a narrow width.");
  return { files: cur, mediaQueries: report.mediaQueries, notes: report.notes };
}

export async function rewriteClone(files: DraftFile[], brief: Brief, o: { existing?: string; logo?: Upload; images?: Upload[]; ai?: boolean; color?: string; refName?: string; creator?: string; online?: boolean; onStep?: (s: string) => void } = {}): Promise<{ files: DraftFile[]; report: RewriteReport; source: unknown }> {
  const report: RewriteReport = { texts: 0, changedTexts: 0, batches: 0, pictures: 0, placeholders: 0, mediaQueries: 0, notes: [] };
  let cur = files; let source: unknown = {};

  // 0) pages: the copy gets the client's pages
  o.onStep?.("Choosing which pages to keep and naming them like yours…");
  if (o.ai !== false && brief.pages?.length) { const p = await planPages(cur, brief.pages, report.notes); cur = p.files; source = p.source; }

  // 0b) the menu lists only pages the copy has
  { const t = tidyMenu(cur); cur = t.files; if (t.removed) report.notes.push(`${t.removed} menu entr${t.removed === 1 ? "y" : "ies"} that led to pages this site does not have were removed.`); }

  { const d = relinkDead(cur); cur = d.files; if (d.changed) report.notes.push(`${d.changed} link(s) to pages this site does not have now go to the home page.`); }

  // 1) text
  o.onStep?.(`Rewriting every text for ${yourKind(brief.kind)} (the longest step, 2 to 5 minutes)…`);
  { const t = await rewriteTexts(cur, brief, { existing: o.existing, ai: o.ai }); cur = t.files; report.texts = t.texts; report.changedTexts = t.changed; report.batches = t.batches; report.notes.push(...t.notes); }
  if (o.ai !== false) { try { const a = await rewriteAttributes(cur, brief, o.existing ?? ""); cur = a.files; if (a.changed) report.notes.push(`${a.changed} picture description(s), tooltip(s), form placeholder(s) and button label(s) were rewritten too.`); } catch { /* the texts above stand */ } }
  if (o.ai !== false) { try { const v = await varyRepeats(cur, brief, o.existing ?? ""); cur = v.files; if (v.varied) report.notes.push(`${v.varied} repeated sentence(s) on cards and lists were rewritten so each item says something different.`); } catch { /* the first rewrite stands */ } }

  { const st = removeInventedStats(cur, brief, o.existing ?? ""); cur = st.files; if (st.removed) report.notes.push(`${st.removed} strip(s) of big figures from the reference (members, events, years) were removed, because those numbers are not yours. Add your own real figures with Add section if you want them.`); }

  o.onStep?.("Putting in your name, logo, titles and descriptions…");
  // 1b) the reference's name, logo, titles and descriptions become the client's
  { const b = brandSwap(cur, brief, { refName: o.refName, creator: o.creator, logo: o.logo }); cur = b.files; report.notes.push(...b.notes); }

  o.onStep?.("Choosing pictures…");
  // 2) pictures: the client's own replace the copied ones; the rest stay as copied
  const slots = imageSlots(cur, { raster: true }).filter((s) => !/^(images\/)?(favicon|apple-touch)/i.test(s.path)).slice(0, 40);
  const own = [...(o.images ?? [])];
  const logoSlot = o.logo ? slots.find((s) => /logo/i.test(s.path) || /logo/i.test(s.alt)) : undefined;
  if (o.logo && logoSlot) { const r = replaceImage(cur, logoSlot.path, { name: "logo", type: o.logo.type, b64: o.logo.b64 }); if (r.ok) { cur = r.files; report.pictures++; } }
  const rest = slots.filter((s) => s !== logoSlot && !/logo/i.test(s.path));
  // Where the client has too few photos of their own, free online photos (CC0) that fit what they do take the biggest places; every other picture stays as copied.
  let stock: { path: string; content: string; credit: string }[] = [];
  if (o.online !== false && rest.length > own.length) {
    // the searches fit the client's kind of business; a software product gets none (a stock photo of strangers would pose as its team or customers)
    for (const q of photoQueries(brief.kind)) { try { stock.push(...await findStockPhotos(q, 3)); } catch { /* the search is a nice-to-have */ } if (stock.length >= Math.min(14, rest.length - own.length)) break; }
    stock = stock.filter((p, i, a) => a.findIndex((x) => x.content === p.content) === i);
  }
  const pool: Upload[] = [...own, ...stock.map((p, i): Upload => ({ name: `online-${i + 1}`, type: /\.png$/i.test(p.path) ? "image/png" : /\.webp$/i.test(p.path) ? "image/webp" : "image/jpeg", b64: p.content }))];
  rest.sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));
  const seenPaths = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const s = rest[i]; if (seenPaths.has(s.path)) continue; seenPaths.add(s.path);
    if (!cur.some((f) => f.path === s.path)) continue;   // already swapped along with another slot that used the same file
    if (i < pool.length) { const p = pool[i]; const r = replaceImage(cur, s.path, { name: p.name, type: p.type, b64: p.b64 }); if (r.ok) { cur = r.files; report.pictures++; } }
    // no photo of the client's own for this place: the copied picture stays, so the site is complete and looks like the reference
  }
  if (stock.length) { cur = [...cur, { path: "images/CREDITS.txt", content: Buffer.from(`Free online photos used on this site (CC0 / public domain, no attribution required):\nChosen with the safe photo filter (v2).\n\n${stock.map((p) => p.credit).join("\n")}\n`).toString("base64"), b64: true }]; report.notes.push("Some pictures are free online photos that fit your kind of site. They are not photos of your own place or people, so replace them when you have your own."); }
  const kept = rest.length - report.pictures + (o.logo && logoSlot ? 1 : 0);
  if (kept > 0) report.notes.push(`${kept} picture(s) are the reference's own images, kept so the site looks complete. Replace them with your own photos before you publish (click a picture, or use Pages > pictures).`);

  // 2b) every phone, email, WhatsApp, social icon, map and form is the client's own, never the template maker's
  { const c = bindContacts(cur, brief); cur = c.files; report.notes.push(...c.notes); }

  // 2c) the client's colour is the site's main accent, even if the AI or the reference chose another
  if (o.color) { const b = enforceBrand(cur, o.color); cur = b.files; report.notes.push(...b.notes); }

  o.onStep?.("Final checks…");
  // 3) phones
  { const m = addMotion(cur); cur = m.files; if (m.added) report.notes.push("The reference did not animate, so scroll reveals and a header that reacts to scrolling were added."); }
  { const r = makeResponsive(cur); cur = r.files; report.mediaQueries = r.mediaQueries; report.notes.push(...r.notes); }
  return { files: cur, report, source };
}
