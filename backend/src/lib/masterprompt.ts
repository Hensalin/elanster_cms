import type { Brief } from "./aibrief";
import type { buildDesign } from "./aibrief";
import type { Ref } from "./framerrefs";
import { ANALYSIS_LABELS, type Analysis } from "./inspiration";
import { SKILLS_SYSTEM } from "./skills";

/* The master prompt for AI website generation: ONE AI call. It has two parts.
   - The system prompt (MASTER_SYSTEM = skills.ts): every skill area, in order: design, reference clone, anti-AI-slop, craft and Vercel
     interface rules, responsive, text / copy, visitor pain points, self-review. It never changes between requests, so Anthropic's prompt
     cache (ai.ts) and Gemini's implicit cache make it cheap after the first request.
   - The user prompt (buildMasterPrompt): this client's fact sheet, the detected facts about the chosen reference, and its notes. */

/** The short rule set used where a whole-site prompt would be too big (one section's three alternative styles, sectionstyles.ts). */
export const DESIGN_RULES = `Craft: one bold idea (usually the hero), everything else quiet. 1–2 typefaces with a clear type scale; body 65–75ch; more space above headings than below; nested radii concentric; shadows with offset and soft blur; themed ::selection and focus ring; every control has hover, focus-visible and active states; vary section rhythm on purpose.
Never, unless the reference does it: cream + serif + terracotta, or black + one neon accent; identical rounded card grids with grey shadows; a label or pill above headings; 01/02/03 on things that are not steps; one coloured or italic word in a headline; gradient text; glass/blur as decoration; a coloured bar down one side of a box; emoji or glyph icons; identical icon-in-circle feature grids; strips of big numbers; the same fade-in on every section (motion should be varied and purposeful, never absent); captions under images; filler words (welcome to, experience, journey, elevate, unlock, seamless, cutting-edge, passionate, world-class, vibrant, tailored).
Copy: sounds like a real person there wrote it. Specific, plain, active voice, sentence case, varied sentence length. Buttons say what happens. Never invent facts, names, numbers, quotes or reviews.
Quality floor: responsive 360–1440px with no horizontal scroll; header/nav/main/footer landmarks; one h1; skip link; alt text; labelled inputs with correct types; text contrast ≥ 4.5:1; prefers-reduced-motion respected; all content visible without JavaScript.`;

export const MASTER_SYSTEM = SKILLS_SYSTEM;

export type Fidelity = "close" | "inspired" | "loose";
export type ImageStyle = "reference" | "photos" | "illustrations";

const FIDELITY: Record<Fidelity, string> = {
  close: "Fidelity close: match the reference closely (structure, section order, grid, spacing rhythm, type, colour roles, component shapes, image style and placement). Its colours and fonts win; use the brand colour only as a secondary accent. Change every word, picture, icon, illustration and line of code.",
  inspired: "Fidelity inspired: keep the reference's structure, section order and spacing rhythm; take your fonts from a different Google Fonts pairing and build the palette around the brand colour. Change every word, picture, icon and line of code.",
  loose: "Fidelity loose: keep only the reference's mood and one signature idea; the layout is your own. Change every word, picture, icon and line of code.",
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const line = (label: string, v: string | string[] | undefined) => {
  const t = Array.isArray(v) ? v.filter(Boolean).join("; ") : (v ?? "").trim();
  return t ? `${label}: ${t}\n` : "";
};
const lines = (label: string, v: string | undefined) => { const a = (v ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean); return a.length ? `${label}:\n${a.map((x) => `- ${x}`).join("\n")}\n` : ""; };

export type MasterInput = {
  brief: Brief & { fidelity?: Fidelity; imageStyle?: ImageStyle };
  design: ReturnType<typeof buildDesign>;
  ref?: Ref | null;
  analysis?: Analysis | null;
  refFacts?: string;           // detected from the reference's live page (refdesign.ts)
  lookFacts?: string;          // detected from the client's own HTML file (refdesign.ts detectFromFiles)
  assetNotes?: string[];       // "images/logo.png: logo" lines (files that already exist)
  hasOwnPhotos?: boolean;
  hasStockPhotos?: boolean;
  colors?: string[];
  existing?: string;
};

/** The user message of the single generation call: the fact sheet, the pages, the images rule and the reference. */
export function buildMasterPrompt(m: MasterInput): string {
  const b = m.brief, d = m.design;
  const fidelity: Fidelity = b.fidelity ?? "close";
  const imageStyle: ImageStyle = b.imageStyle ?? "reference";
  const contact = [b.phone && `phone ${b.phone}`, b.email && `email ${b.email}`, b.address && `address ${b.address}`, b.whatsapp && `WhatsApp ${b.whatsapp}`, b.social && `social ${b.social}`].filter(Boolean) as string[];
  const pages = d.pages.map((p) => `${p.title} (${p.file})`).join(", ");

  const imageRule = [
    m.hasOwnPhotos ? "Use only the client's own photos listed in Assets." : m.hasStockPhotos ? "Stock photos in Assets are generic: use them for atmosphere only, never as this church's real people or place." : "No photo files exist: use inline SVG illustration, pattern and CSS.",
    imageStyle === "reference" && m.ref ? "Every picture, illustration and icon follows the reference's image style (kind, framing, colour treatment, crops, line style) but shows this church's own subject for its section."
      : imageStyle === "illustrations" ? "Illustrations and icons: one custom inline-SVG style made for this brand, matching each section's subject."
      : "Prefer real-photo layouts; describe each photo slot's ideal subject in its alt text.",
  ].join(" ");

  let out = `# ${b.name}: ${b.kind}\n\nFACT SHEET (the only source of facts; use nothing else, invent nothing)\n`;
  out += line("What it is", b.about);
  out += line("For whom", b.audience);
  out += lines("What a first-time visitor worries about, with the church's answer where it has one (pain points, skill 7)", b.pains);
  out += line("What is true here and not elsewhere", b.different);
  out += line("What it is not or does not do", b.limits);
  out += lines("Offer, services, ministries", b.services);
  out += line("The site must achieve", b.goals);
  out += line("Features asked for (only with real content from this sheet)", b.features);
  out += line("Other facts and notes", b.notes);
  out += contact.length ? `Contact (use exactly): ${contact.join("; ")}\n` : "";
  if (m.existing?.trim()) out += `Existing content (reuse, keep facts exactly):\n<content>\n${clip(m.existing.trim(), 6000)}\n</content>\n`;
  out += `\nSETTINGS\nLanguage: ${b.language}. Voice: ${b.tone}. Mode: ${b.mode}.\n`;
  out += `Brand colour: ${b.color}${m.colors?.length ? `; extra: ${m.colors.join(", ")}` : ""}. ${m.refFacts && fidelity !== "inspired" ? "Fonts and the palette come from the detected reference facts." : "Choose a distinctive Google Fonts pairing that fits this brand and voice, and build the palette around the brand colour."}\n`;
  out += `Pages: ${pages}. Choose each page's sections from the reference's structure and the fact sheet. Do not add a trust strip, stat strip, testimonials, ratings or partner logos unless the fact sheet supplies real ones.\n`;
  if (m.assetNotes?.length) out += `Assets (exact paths):\n${m.assetNotes.join("\n")}\n`;
  out += `Images: ${imageRule}\n`;
  if (m.lookFacts) out += `
THE CLIENT'S OWN LOOK (they supplied an HTML file; this is the design to follow, even over the reference where they differ; take no words or pictures from it):
${m.lookFacts}
`;
  if (m.ref) {
    out += `\nREFERENCE: "${m.ref.name}"${m.ref.creator ? ` by ${m.ref.creator}` : ""} (${m.ref.url}). ${FIDELITY[fidelity]}\n`;
    if (m.refFacts) out += `${m.refFacts}\n`;
    if (m.analysis) for (const [k, label] of ANALYSIS_LABELS) {
      const v = (m.analysis[k] ?? "").trim();
      if (v && !/^not clear/i.test(v)) out += `- ${label}: ${clip(v.replace(/\s+/g, " "), 240)}\n`;
    }
  }
  return out;
}

/** Rough token count (about 4 characters per token for English prompts). */
export const approxTokens = (s: string) => Math.ceil(s.length / 4);
