import type { z } from "zod";
import type { DraftFile } from "@/db/schema";
import { askAI } from "./ai";
import type { briefSchema } from "./aibrief";
import { ANTI_SLOP, COPY, PAIN_POINTS, SEO_PERF, TYPOGRAPHY } from "./skills";
import { applyDraftEdits, draftFields } from "./draftfields";
import { imageSlots, replaceImage } from "./draftassets";
import { findStockPhotos } from "./stockphotos";
import { readThemeVars, setThemeVars } from "./theme";

/* "Copy the whole website, then make it mine": a reference's demo has been copied into a draft (refclone.ts); this swaps its content for the client's.
   - Every piece of text goes to the AI in a few batches (one call per ~200 texts, the fixed instructions are cached) and comes back as new words for the
     same place, written from the client's own facts. Only text the editor already knows about is replaced, so layout, structure and scripts stay exactly as copied.
   - Every photograph is replaced: with the client's own pictures first, then free stock photos, and where there are none, a plain tinted frame of the same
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
${COPY}
${PAIN_POINTS}
${ANTI_SLOP}
${SEO_PERF}
${TYPOGRAPHY}`;

const clean = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
function parseJson(text: string): Record<string, string> {
  const a = text.indexOf("{"), b = text.lastIndexOf("}"); if (a < 0 || b <= a) return {};
  try { const j = JSON.parse(text.slice(a, b + 1)) as Record<string, unknown>; const out: Record<string, string> = {}; for (const [k, v] of Object.entries(j)) if (typeof v === "string") out[k] = clean(v); return out; } catch { return {}; }
}
const facts = (b: Brief, existing: string) => [
  `Name: ${b.name}`, `Kind: ${b.kind}`, `About: ${b.about}`, b.audience && `For: ${b.audience}`, b.services && `What they offer / do: ${b.services}`, b.pains && `Visitors' worries: ${b.pains}`, b.different && `What is different: ${b.different}`,
  b.limits && `Limits: ${b.limits}`, `Voice: ${b.tone}`, b.language && `Language: ${b.language}`, b.address && `Address: ${b.address}`, b.phone && `Phone: ${b.phone}`, b.email && `Email: ${b.email}`,
  b.pages?.length && `Pages the client wants (name the menu and page headings after these): ${b.pages.join(", ")}`, b.goals?.length && `Goals of the site: ${b.goals.join(", ")}`, b.features?.length && `Features they want: ${b.features.join(", ")}`, b.social && `Social links: ${b.social}`,
  b.notes && `Notes: ${b.notes}`, existing.trim() && `Existing content from the client:\n${existing.trim().slice(0, 3000)}`,
].filter(Boolean).join("\n");

/** The texts worth rewriting, each with its place (so the AI can tell a menu word from a paragraph). */
export function rewritable(files: DraftFile[]): { key: string; tag: string; text: string; page: string }[] {
  const f = draftFields(files); const seen = new Set<string>(); const out: { key: string; tag: string; text: string; page: string }[] = []; const pageOf = new Map(f.files.flatMap((p) => p.fields.map((x) => [x.key, p.path] as const)));
  for (const x of [...f.global, ...f.files.flatMap((p) => p.fields)]) {
    if (seen.has(x.key) || x.text.length < 2 || x.text.length > 700 || !/\p{L}/u.test(x.text)) continue;
    seen.add(x.key); out.push({ key: x.key, tag: x.tag, text: x.text, page: pageOf.get(x.key) ?? "every page" });
  }
  return out;
}

const tint = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#e7e4de"/></svg>`;
const typeOf = (p: string): Upload["type"] => (/\.png$/i.test(p) ? "image/png" : /\.webp$/i.test(p) ? "image/webp" : "image/jpeg");

export async function rewriteClone(files: DraftFile[], brief: Brief, o: { existing?: string; logo?: Upload; images?: Upload[]; ai?: boolean; color?: string } = {}): Promise<{ files: DraftFile[]; report: RewriteReport }> {
  const report: RewriteReport = { texts: 0, changedTexts: 0, batches: 0, pictures: 0, placeholders: 0, mediaQueries: 0, notes: [] };
  let cur = files;

  // 1) text
  const items = rewritable(cur).slice(0, 600); report.texts = items.length;
  if (o.ai !== false && items.length) {
    const BATCH = 200; const values: Record<string, string> = {}; const factText = facts(brief, o.existing ?? "");
    for (let i = 0; i < items.length; i += BATCH) {
      const part = items.slice(i, i + BATCH); report.batches++;
      const user = `CLIENT BRIEF\n${factText}\n\nTEXTS TO REWRITE (key, role, current text):\n${part.map((x) => JSON.stringify({ k: x.key, page: x.page, role: x.tag, text: x.text })).join("\n")}\n\nReturn the JSON object now.`;
      const r = await askAI({ system: SYSTEM, messages: [{ role: "user", content: user }], maxTokens: 12000, timeoutMs: 200_000 });
      const got = parseJson(r.text); const keys = new Set(part.map((x) => x.key));
      for (const [k, v] of Object.entries(got)) if (keys.has(k) && v && v.length <= 900) values[k] = v;
    }
    const changed = items.filter((x) => values[x.key] && values[x.key] !== x.text);
    if (changed.length) { const r = applyDraftEdits(cur, Object.fromEntries(changed.map((x) => [x.key, values[x.key]]))); cur = r.files; report.changedTexts = r.changed; }
    if (report.changedTexts < items.length * 0.5) report.notes.push(`Only ${report.changedTexts} of ${items.length} texts were rewritten. Check the pages and use the AI box on any part that still reads like the original.`);
  }

  // 2) pictures: the client's own, then free stock photos, then a plain frame of the same shape
  const slots = imageSlots(cur, { raster: true }).filter((s) => !/^(images\/)?(favicon|apple-touch)/i.test(s.path)).slice(0, 40);
  const own = [...(o.images ?? [])];
  const logoSlot = o.logo ? slots.find((s) => /logo/i.test(s.path) || /logo/i.test(s.alt)) : undefined;
  if (o.logo && logoSlot) { const r = replaceImage(cur, logoSlot.path, { name: "logo", type: o.logo.type, b64: o.logo.b64 }); if (r.ok) { cur = r.files; report.pictures++; } }
  const rest = slots.filter((s) => s !== logoSlot && !/logo/i.test(s.path));
  let stock: { path: string; content: string }[] = [];
  if (rest.length > own.length) { try { stock = await findStockPhotos(brief.kind.replace(/\b(website|site)\b/gi, "").trim().slice(0, 60) || "community", Math.min(6, rest.length - own.length)); } catch { stock = []; } }
  const pool: Upload[] = [...own, ...stock.map((s, i): Upload => ({ name: `stock-${i + 1}`, type: typeOf(s.path), b64: s.content }))];
  const seenPaths = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const s = rest[i]; if (seenPaths.has(s.path)) continue; seenPaths.add(s.path);
    if (!cur.some((f) => f.path === s.path)) continue;   // already swapped along with another slot that used the same file
    if (pool.length) { const p = pool[i % pool.length]; const r = replaceImage(cur, s.path, { name: p.name, type: p.type, b64: p.b64 }); if (r.ok) { cur = r.files; report.pictures++; } }
    else { const w = Math.min(Math.max(s.width ?? 800, 100), 2400), h = Math.min(Math.max(s.height ?? 600, 60), 2400); const r = replaceImage(cur, s.path, { name: "photo-frame", type: "image/svg+xml" as never, b64: Buffer.from(tint(w, h)).toString("base64") }); if (r.ok) { cur = r.files; report.placeholders++; } }
  }
  if (report.placeholders) report.notes.push(`${report.placeholders} picture(s) are plain frames, because no photos were supplied. Click one and upload your own or make one with AI.`);
  if (stock.length) report.notes.push("Some pictures are free stock photos. They are not photos of your church, so replace them when you have your own.");

  // 2b) the brand colour, only when the client asked for it: the reference's own main colour variable is overridden
  if (o.color && /^#[0-9a-f]{6}$/i.test(o.color)) {
    const names = Object.keys(readThemeVars(cur)).filter((n) => /primary|accent|brand/i.test(n) && !/(text|ink|bg|background|font|radius)/i.test(n));
    const r = names.length ? setThemeVars(cur, Object.fromEntries(names.slice(0, 3).map((n) => [n, o.color!]))) : null;
    if (r && r.ok) cur = r.files; else report.notes.push("The copied website does not keep its colours in named variables, so your brand colour was not applied. Change colours by clicking an element in the editor.");
  }

  // 3) phones
  const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  cur = cur.map((f) => (!f.b64 && /\.html?$/i.test(f.path) && !/<meta[^>]+name=["']viewport["']/i.test(f.content) ? { ...f, content: /<head[^>]*>/i.test(f.content) ? f.content.replace(/<head([^>]*)>/i, `<head$1>\n  ${VIEWPORT}`) : f.content } : f));
  const css = cur.filter((f) => !f.b64 && /\.css$/i.test(f.path)); report.mediaQueries = css.reduce((n, f) => n + (f.content.match(/@media[^{]*\b(max|min)-width/gi)?.length ?? 0), 0);
  const SAFE = "/* keeps the copied layout inside small screens */\nimg,video,iframe,svg{max-width:100%}\nimg,video{height:auto}\ntable{display:block;max-width:100%;overflow-x:auto}\npre,code{overflow-x:auto;max-width:100%}\nhtml{-webkit-text-size-adjust:100%}\n";
  const main = css[0]; if (main && !main.content.includes("keeps the copied layout inside small screens")) cur = cur.map((f) => (f === main ? { ...f, content: main.content + (main.content.endsWith("\n") ? "" : "\n") + SAFE } : f));
  if (css.length && !report.mediaQueries) report.notes.push("This reference has no phone-size layout rules of its own, so it may look cramped on a phone. Check the preview at a narrow width.");
  return { files: cur, report };
}
