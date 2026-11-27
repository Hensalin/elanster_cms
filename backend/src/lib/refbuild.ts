import { z } from "zod";
import { briefSchema, buildDesign, buildPrompt } from "./aibrief";
import { generateSite, SYSTEM } from "./aisite";
import { buildMasterPrompt, MASTER_SYSTEM } from "./masterprompt";
import { referenceBlock, type Analysis } from "./inspiration";
import { findStockPhotos } from "./stockphotos";
import { detectFromFiles, detectReferenceDesign } from "./refdesign";
import { completeSite } from "./sitecomplete";
import { bindContacts } from "./contactbind";
import { enforceBrand } from "./brand";
import { probeSite } from "./sitecheck";
import type { Ref } from "./framerrefs";
import type { DraftFile } from "@/db/schema";

const asset = z.object({ name: z.string().max(60), type: z.enum(["image/png", "image/jpeg", "image/webp"]), b64: z.string().max(3_400_000).regex(/^[A-Za-z0-9+/=]+$/) });
export const buildBody = z.object({
  brief: briefSchema, existing: z.string().max(40_000).default(""), colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(5).default([]),
  logo: asset.optional(), images: z.array(asset).max(6).default([]),
  look: z.object({ html: z.string().max(200_000), css: z.string().max(300_000).default("") }).optional(),   // the client's own HTML (and CSS) to take the look from
});
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;

// A clean search term for stock photos: "Church website" -> "Church", "Restaurant / cafe" -> "Restaurant / cafe" (kept short).
const stockQuery = (kind: string) => kind.replace(/\b(website|site|company|business)\b/gi, "").trim().slice(0, 60) || kind;

/** The client's brief + the reference observations + their own logo and pictures → PROMPT.md, then the website files.
    When the client gave no photos of their own, a few free, public-domain stock photos fill the gap automatically
    (see stockphotos.ts) rather than leaving the site with shapes and gradients only; the client's own photos, when
    given, always come first and the stock search is skipped entirely. */
export async function buildFromReference(d: z.infer<typeof buildBody>, ref: Ref, analysis: Analysis | null) {
  const assets: DraftFile[] = []; const notes: string[] = []; const credits: string[] = [];
  if (d.logo) { assets.push({ path: `images/logo.${EXT[d.logo.type]}`, content: d.logo.b64, b64: true }); notes.push(`- Logo: \`images/logo.${EXT[d.logo.type]}\` (use it in the header and footer, with alt text "${d.brief.name} logo")`); }
  d.images.forEach((im, i) => { assets.push({ path: `images/photo-${i + 1}.${EXT[im.type]}`, content: im.b64, b64: true }); notes.push(`- Photo ${i + 1}: \`images/photo-${i + 1}.${EXT[im.type]}\` (the client's own picture, "${im.name.replace(/[^\w .-]/g, "")}")`); });
  let stockNote = "";
  if (!d.images.length) {
    const stock = await findStockPhotos(stockQuery(d.brief.kind), 4);
    for (const s of stock) { assets.push({ path: s.path, content: s.content, b64: true }); credits.push(s.credit); }
    if (stock.length) {
      notes.push(...stock.map((s, i) => `- Stock photo ${i + 1}: \`${s.path}\` (free, generic — NOT a real photo of this business)`));
      assets.push({ path: "images/CREDITS.txt", content: Buffer.from(`Free stock photos used on this site (all CC0 / public domain, no attribution legally required):\nChosen with the church-safe photo filter (v2).\n\n${credits.join("\n")}\n`).toString("base64"), b64: true });
      stockNote = "- **Use the free stock photos listed below for general atmosphere (hero backgrounds, section imagery) only — never caption or describe one as if it shows this business's real staff, building, products or location, since it doesn't.** Add inline SVG and CSS shapes for any other decoration.";
    }
  }
  const brief = { ...d.brief, inspiration: d.brief.inspiration || `Reference: ${ref.name}` };
  // One master prompt, one AI call (masterprompt.ts). The older PROMPT.md path is kept in legacyPrompt() for comparison.
  // The reference's real fonts, colours, sizes, radii, widths and section structure, read from its live demo page (no AI, no tokens).
  const refFacts = await detectReferenceDesign(ref).catch(() => "");
  const lookFacts = d.look ? detectFromFiles(d.look.html, d.look.css) : "";
  const md = buildMasterPrompt({ lookFacts,
    brief, design: buildDesign(brief), ref, analysis, refFacts, colors: d.colors, existing: d.existing,
    assetNotes: notes.map((n) => n.replace(/^- /, "").replace(/`/g, "")), hasOwnPhotos: d.images.length > 0, hasStockPhotos: !!stockNote,
  });
  const generated = await generateSite(md, undefined, MASTER_SYSTEM);
  // The AI often stops after a few pages: the pages the client chose that are missing are written afterwards, and links and menu names are put right.
  const done = await completeSite(generated, d.brief, { existing: d.existing });
  let files: DraftFile[] = [...done.files.map((f): DraftFile => ({ path: f.path, content: f.content })), ...assets];
  const extra: string[] = [];
  if (/^#[0-9a-f]{6}$/i.test(d.brief.color ?? "")) { const b = enforceBrand(files, d.brief.color); files = b.files; extra.push(...b.notes); }
  { const c = bindContacts(files, d.brief); files = c.files; extra.push(...c.notes); }
  for (const c of probeSite(files, d.brief)) if (c.status === "fail" || (c.status === "warn" && ["brand", "contrast", "contacts"].includes(c.id))) extra.push(`${c.label}: ${c.detail}`);
  return { files, promptMd: md, notes: [...notes, ...done.notes, ...extra] };
}

/** The previous PROMPT.md for the same input (not sent anywhere): used only to measure the master prompt's savings. */
export function legacyPrompt(d: z.infer<typeof buildBody>, ref: Ref, analysis: Analysis | null, notes: string[] = []) {
  const brief = { ...d.brief, inspiration: d.brief.inspiration || `Reference: ${ref.name}` };
  let md = buildPrompt(brief, buildDesign(brief));
  const extra = [
    notes.length ? `\n## Client's own brand assets (files that already exist, reference them by these exact relative paths)\n${notes.join("\n")}` : "",
    d.colors.length ? `\n## Extra brand colours\n${d.colors.join(", ")}` : "",
    d.existing.trim() ? `\n## Existing website content from the client (reuse and improve it; keep facts exactly)\n<content>\n${d.existing.trim()}\n</content>` : "",
    referenceBlock(ref, analysis),
  ].join("\n");
  md = md.replace("\n## Output format", `${extra}\n## Output format`);
  return SYSTEM + "\n\n" + md;
}
