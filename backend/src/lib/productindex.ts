/* The PRODUCT INDEX (docs/product-index-template.md): one file with everything about the client's product, the way Claude learned it from
   the product's own repository before designing. It is read here by its fixed headings (## 1 Identity ... ## 13 Sample data, ### per item),
   so the CMS can fill the form from it, show the person what it understood, keep sample values apart from facts, and give the build the
   whole file. No AI is used: the file is the client's own words. */

export type IndexFeature = { name: string; does: string; screen: string };
export type IndexRole = { name: string; desc: string; price: string; can: string[]; cannot: string[] };
export type IndexScreen = { name: string; device: string; shows: string; labels: string };
export type ProductIndex = {
  name: string; oneLine: string; about: string; kind: string; goal: string; goal2: string; tone: string; language: string;
  audience: string; pains: string[]; different: string; limits: string;
  features: IndexFeature[]; steps: { title: string; text: string }[]; roles: IndexRole[]; trust: { title: string; text: string }[];
  screens: IndexScreen[]; proof: { testimonials: string; logos: string; numbers: string; awards: string }; faq: { q: string; a: string }[];
  extra: Record<string, string>; contact: { email: string; phone: string; whatsapp: string; address: string; app: string; demo: string; social: string };
  brand: { color: string; color2: string; fonts: string; avoid: string }; sample: string[];
};
export type IndexRead = { index: ProductIndex; understood: string[]; missing: string[]; warnings: string[] };

const SECTIONS: [keyof typeof IDS, RegExp][] = [];
const IDS = { sample: /sample data|^sample/i, identity: /identity/i, audience: /audience/i, features: /feature/i, steps: /how it works|steps/i, roles: /roles?|plans?|pricing/i, trust: /trust|safety|security/i,
  screens: /screen/i, proof: /proof|testimonial/i, faq: /faq|question/i, extra: /extra/i, contact: /contact|links/i, brand: /brand/i };
for (const [k, re] of Object.entries(IDS)) SECTIONS.push([k as keyof typeof IDS, re]);

/** True for a file written from the template (its first heading says PRODUCT INDEX). */
export const isProductIndex = (text: string) => /^\s*(?:<!--[\s\S]*?-->\s*)*#\s*PRODUCT INDEX\b/i.test(text ?? "");

/** A value still holding the template's placeholder (<...>), a dash or nothing counts as empty. */
const clean = (v: string | undefined) => { const t = (v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(); return /^[-—–.]*$/.test(t) || /^none( yet)?$/i.test(t) ? "" : t; };
const keyOf = (k: string) => k.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9 /]+/g, " ").replace(/\s+/g, " ").trim();

type Block = { title: string; kv: Record<string, string>; lists: Record<string, string[]>; body: string[]; numbered: string[] };
function readBlock(title: string, lines: string[]): Block {
  const b: Block = { title, kv: {}, lists: {}, body: [], numbered: [] }; let cur = "";
  for (const raw of lines) {
    if (!raw.trim()) continue;
    const indent = raw.length - raw.trimStart().length; const line = raw.trim();
    const num = /^\d+[.)]\s+(.+)$/.exec(line);
    if (num && indent < 2) { b.numbered.push(num[1]); cur = ""; continue; }
    const kv = /^[-*]\s+([^:]{1,70}):\s*(.*)$/.exec(line);
    if (kv && indent < 2) { cur = keyOf(kv[1]); b.kv[cur] = kv[2]; continue; }
    const item = /^[-*]\s+(.+)$/.exec(line);
    if (item) { const k = indent >= 2 && cur ? cur : ""; (b.lists[k] ??= []).push(item[1]); continue; }
    b.body.push(line);
  }
  return b;
}
/** The value of the first key that starts with one of the names. */
const val = (b: Block | undefined, ...names: string[]) => { if (!b) return ""; for (const n of names) { const k = Object.keys(b.kv).find((x) => x.startsWith(n)); if (k !== undefined) return clean(b.kv[k]); } return ""; };
const list = (b: Block | undefined, ...names: string[]) => { if (!b) return []; for (const n of names) { const k = Object.keys(b.lists).find((x) => x.startsWith(n)); if (k !== undefined) return b.lists[k].map(clean).filter(Boolean); } return []; };
/** "Title — text" or "Title - text" or "Title: text". */
const split = (s: string) => { const m = /^(.{2,80}?)\s+[—–-]\s+(.+)$/.exec(s) ?? /^(.{2,80}?):\s+(.+)$/.exec(s); return m ? { title: clean(m[1]), text: clean(m[2]) } : { title: clean(s), text: "" }; };

/** Reads the index file. Unknown headings are kept under extra; nothing is invented and placeholders count as empty. */
export function parseProductIndex(text: string): IndexRead {
  const src = (text ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/\r\n?/g, "\n");
  const title = clean(/^#\s*PRODUCT INDEX\s*[—–-]?\s*(.*)$/im.exec(src)?.[1] ?? "");
  // sections by ## heading, items by ### heading
  const secs: { id: string; head: string; intro: string[]; items: { title: string; lines: string[] }[] }[] = [];
  let sec: (typeof secs)[number] | null = null; let item: { title: string; lines: string[] } | null = null;
  for (const line of src.split("\n")) {
    const h2 = /^##\s+(?:\d+\.?\s*)?(.+)$/.exec(line); const h3 = /^###\s+(.+)$/.exec(line);
    if (h2) { const head = h2[1].trim(); const id = SECTIONS.find(([, re]) => re.test(head))?.[0] ?? `extra:${head}`; sec = { id, head, intro: [], items: [] }; secs.push(sec); item = null; continue; }
    if (h3 && sec) { item = { title: clean(h3[1]), lines: [] }; sec.items.push(item); continue; }
    if (!sec) continue;
    (item ? item.lines : sec.intro).push(line);
  }
  const get = (id: string) => secs.find((s) => s.id === id);
  const blk = (id: string) => { const s = get(id); return s ? readBlock(s.head, s.intro) : undefined; };
  const items = (id: string) => (get(id)?.items ?? []).filter((i) => i.title).map((i) => readBlock(i.title, i.lines));

  const idn = blk("identity"), aud = blk("audience"), con = blk("contact"), br = blk("brand"), pr = blk("proof"), ex = blk("extra"), sm = blk("sample");
  const stepsBlk = blk("steps"); const trustBlk = blk("trust");
  const hex = (s: string) => (/^#[0-9a-f]{6}$/i.test(s.trim()) ? s.trim().toLowerCase() : /^#[0-9a-f]{3}$/i.test(s.trim()) ? `#${s.trim().slice(1).split("").map((c) => c + c).join("")}`.toLowerCase() : "");
  const index: ProductIndex = {
    name: val(idn, "name") || title, oneLine: val(idn, "one line"), about: val(idn, "what it does"), kind: val(idn, "kind"),
    goal: val(idn, "website goal", "main action"), goal2: val(idn, "second action"), tone: val(idn, "tone"), language: val(idn, "language"),
    audience: val(aud, "who it is for"), pains: list(aud, "their worries", "worries", "pains"), different: val(aud, "what is true"), limits: val(aud, "what you are not"),
    features: items("features").map((b) => ({ name: b.title, does: val(b, "what it does") || clean(b.body.join(" ")), screen: val(b, "screen") })),
    steps: (stepsBlk?.numbered ?? []).map(split).filter((s) => s.title),
    roles: items("roles").map((b) => ({ name: b.title, desc: val(b, "short description", "description"), price: val(b, "price"), can: list(b, "can"), cannot: list(b, "cannot") })),
    trust: [...(trustBlk?.lists[""] ?? []), ...(trustBlk?.numbered ?? [])].map(split).filter((s) => s.title),
    screens: items("screens").map((b) => ({ name: b.title, device: val(b, "device"), shows: val(b, "shows"), labels: val(b, "statuses", "labels") })),
    proof: { testimonials: val(pr, "testimonials"), logos: val(pr, "customer", "logos"), numbers: val(pr, "real numbers"), awards: val(pr, "awards") },
    faq: (get("faq")?.items ?? []).map((i) => ({ q: i.title, a: clean(i.lines.join(" ")) })).filter((x) => x.q && x.a),
    extra: Object.fromEntries([...(ex ? Object.entries(ex.kv).map(([k, v]) => [k, clean(v)] as const) : []), ...secs.filter((s) => s.id.startsWith("extra:")).map((s) => [s.head, clean([...s.intro, ...s.items.flatMap((i) => [i.title, ...i.lines])].join(" "))] as const)].filter(([, v]) => v)),
    contact: { email: val(con, "email"), phone: val(con, "phone"), whatsapp: val(con, "whatsapp"), address: val(con, "address"), app: val(con, "app"), demo: val(con, "demo"), social: val(con, "social") },
    brand: { color: hex(val(br, "main colour", "main color")), color2: hex(val(br, "second colour", "second color")), fonts: val(br, "fonts"), avoid: val(br, "words to avoid") },
    sample: sm ? [...Object.entries(sm.kv).map(([k, v]) => `${k}: ${clean(v)}`).filter((s) => !/:\s*$/.test(s)), ...(sm.lists[""] ?? []).map(clean)].filter(Boolean) : [],
  };
  const understood = [
    index.name && `name "${index.name}"`, index.about && "what it does", index.audience && "audience", index.pains.length && `${index.pains.length} worry/worries`,
    index.features.length && `${index.features.length} feature(s)`, index.steps.length && `${index.steps.length} step(s)`, index.roles.length && `${index.roles.length} role(s) or plan(s)`,
    index.trust.length && `${index.trust.length} trust point(s)`, index.screens.length && `${index.screens.length} screen(s)`, index.faq.length && `${index.faq.length} FAQ(s)`,
    Object.keys(index.extra).length && `${Object.keys(index.extra).length} extra item(s)`, index.brand.color && `colour ${index.brand.color}`,
    index.sample.length && "sample data for the screens",
  ].filter(Boolean) as string[];
  const missing = [
    !index.name && "1 Identity: name", !index.about && "1 Identity: what it does", !index.features.length && "3 Features", !index.steps.length && "4 How it works",
    !index.roles.length && "5 Roles or plans", !index.trust.length && "6 Trust and safety", !index.screens.length && "7 Screens", !index.faq.length && "9 FAQ",
    !(index.proof.testimonials || index.proof.logos || index.proof.numbers || index.proof.awards) && "8 Proof (fine to leave empty: those parts of the reference get other content)",
  ].filter(Boolean) as string[];
  const warnings: string[] = [];
  if (!isProductIndex(text)) warnings.push('The file does not start with "# PRODUCT INDEX", so it may not follow the template.');
  for (const r of index.roles) if (r.price && !/\d/.test(r.price)) warnings.push(`The price of ${r.name} has no number: "${r.price}".`);
  if (/\d/.test(index.proof.numbers) && !/source|from|according|measured/i.test(index.proof.numbers)) warnings.push("Proof numbers have no source. Add where each number comes from, or the site will not show them as facts.");
  return { index, understood, missing, warnings };
}

/** The index without its SAMPLE DATA section: what may be checked as the client's facts (sample values are only for mock-ups). */
export function indexFactsOnly(text: string): string {
  if (!isProductIndex(text)) return text;
  const out: string[] = []; let skip = false;
  for (const line of text.split(/\r?\n/)) { if (/^##\s/.test(line)) skip = /sample data/i.test(line); if (!skip) out.push(line); }
  return out.join("\n");
}

/** Form values the index can fill (the redesign form). The page fills only empty fields and lists the rest as conflicts. */
export function indexFormFill(ix: ProductIndex): Record<string, string | string[]> {
  const tones: Record<string, string> = { calm: "Minimal", clear: "Professional", formal: "Professional", warm: "Friendly", friendly: "Friendly", bold: "Bold", playful: "Playful", elegant: "Elegant", minimal: "Minimal", professional: "Professional" };
  const tone = tones[(ix.tone.split(/[\s,/]+/)[0] ?? "").toLowerCase()] ?? "";
  const out: Record<string, string | string[]> = {
    name: ix.name, purpose: ix.kind, about: [ix.about || ix.oneLine].filter(Boolean).join(" ").slice(0, 1200), audience: ix.audience.slice(0, 300),
    services: ix.features.map((f) => f.name).join("\n").slice(0, 1500), pains: ix.pains.join("\n").slice(0, 1200), different: ix.different.slice(0, 600), limits: ix.limits.slice(0, 400),
    phone: ix.contact.phone, email: ix.contact.email, whatsapp: ix.contact.whatsapp, address: ix.contact.address, social: [ix.contact.social, ix.contact.app && `App: ${ix.contact.app}`, ix.contact.demo && `Demo: ${ix.contact.demo}`].filter(Boolean).join("\n"),
    color: ix.brand.color, color2: ix.brand.color2, language: ix.language.split(/[,;]/)[0]?.trim() ?? "", tone,
    goals: [ix.goal, ix.goal2].filter(Boolean).map((g) => g.slice(0, 60)),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => (Array.isArray(v) ? v.length : !!v)));
}
