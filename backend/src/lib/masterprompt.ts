import type { Brief } from "./aibrief";
import type { buildDesign } from "./aibrief";
import type { Ref } from "./framerrefs";
import { ANALYSIS_LABELS, type Analysis } from "./inspiration";

/* The one master prompt for AI website generation: a single AI call, written to be short.
   It folds in the design skills (Anthropic frontend-design, Impeccable, Vercel interface guidelines, taste-skill,
   unslop), the client's reference, an anti-AI-slop list, the client's content, image rules, copywriting rules and a
   final self-check. Token savings over the older PROMPT.md come from: rules said once in the system prompt instead
   of repeated prose, only non-empty brief fields, one line per page plan, reference notes trimmed per line, and no
   markdown tables. See measureMasterPrompt() for the numbers. */

/** The design, anti-slop, copy and quality rules, said once and shared by the whole-site prompt and the section-styles prompt. */
export const DESIGN_RULES = `Craft: one bold idea (usually the hero), everything else quiet. 1–2 typefaces with a clear type scale; body 65–75ch; more space above headings than below; nested radii concentric; shadows with offset and soft blur; themed ::selection and focus ring; every control has hover, focus-visible and active states; vary section rhythm on purpose.
Never, unless the reference does it: cream + serif + terracotta, or black + one neon accent; identical rounded card grids with grey shadows; ALL-CAPS eyebrow labels above headings; 01/02/03 on things that are not steps; one coloured or italic word in a headline; gradient text; glass/blur as decoration; a coloured bar down one side of a box; emoji or glyph icons; fade-in on every section; captions under images; filler words (welcome to, experience, journey, elevate, unlock, seamless, cutting-edge, passionate, world-class, vibrant, tailored).
Copy: sounds like a real person there wrote it. Specific, plain, active voice, sentence case, varied sentence length. Buttons say what happens. Never invent facts, names, numbers, quotes or reviews: write [what is missing] in square brackets.
Quality floor: responsive 360–1440px with no horizontal scroll; header/nav/main/footer landmarks; one h1; skip link; alt text; labelled inputs with correct types; text contrast ≥ 4.5:1; prefers-reduced-motion respected; all content visible without JavaScript.`;

export const MASTER_SYSTEM = `You are the design director and front-end developer of a small studio whose sites never look templated or AI-made.

Output ONLY files, each exactly:
=== FILE: path/name.ext ===
content
=== END FILE ===
Static HTML/CSS/JS only: no frameworks, no external scripts, no external images (Google Fonts allowed). One HTML file per page (index.html is home), shared css/style.css and js/main.js, relative links. No code comments, no unused CSS.

${DESIGN_RULES}
Editable later: every visible text is plain text in the HTML (never written by JS); every picture is an <img> or a CSS url() pointing to a file path; icons and illustrations are inline <svg>.
Before answering, check your result against these rules, the brief and the reference, and fix what fails. Do not output the check.`;

export type Fidelity = "close" | "inspired" | "loose";
export type ImageStyle = "reference" | "photos" | "illustrations";

const FIDELITY: Record<Fidelity, string> = {
  close: "Match it closely: layout structure, section order, grid, spacing rhythm, type feel, colour mood, component shapes, image style and image placement. Change all words, pictures, icons, illustrations and code; never copy them or name the reference.",
  inspired: "Keep its layout structure, section order and spacing rhythm; choose your own fonts and colours for this brand. Never copy its words, pictures, icons or code.",
  loose: "Take only its mood and one signature idea; the layout is your own. Never copy its words, pictures, icons or code.",
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const line = (label: string, v: string | string[] | undefined) => {
  const t = Array.isArray(v) ? v.filter(Boolean).join("; ") : (v ?? "").trim();
  return t ? `${label}: ${t}\n` : "";
};

export type MasterInput = {
  brief: Brief & { fidelity?: Fidelity; imageStyle?: ImageStyle };
  design: ReturnType<typeof buildDesign>;
  ref?: Ref | null;
  analysis?: Analysis | null;
  assetNotes?: string[];      // "images/logo.png: logo" lines (files that already exist)
  hasOwnPhotos?: boolean;
  hasStockPhotos?: boolean;
  colors?: string[];
  existing?: string;
};

/** The user message of the single generation call. */
export function buildMasterPrompt(m: MasterInput): string {
  const b = m.brief, d = m.design;
  const fidelity: Fidelity = b.fidelity ?? "close";
  const imageStyle: ImageStyle = b.imageStyle ?? "reference";
  const contact = [b.phone && `phone ${b.phone}`, b.email && `email ${b.email}`, b.address && `address ${b.address}`, b.whatsapp && `WhatsApp ${b.whatsapp}`, b.social && `social ${b.social}`].filter(Boolean) as string[];
  const pages = d.pages.map((p) => `${p.title} (${p.file}): ${p.sections.join(", ")}`).join("\n");

  const imageRule = [
    m.hasOwnPhotos ? "Use only the client's own photos listed in Assets." : m.hasStockPhotos ? "Stock photos in Assets are generic: use them for atmosphere only, never as this business's real people or place." : "No photo files exist: use inline SVG illustration, pattern and CSS.",
    imageStyle === "reference" && m.ref ? "Every picture, illustration and icon follows the reference's image style (type, framing, colour treatment, crops, line style) but shows this business's own subject for its section."
      : imageStyle === "illustrations" ? "Illustrations and icons: one custom inline-SVG style made for this brand, matching each section's subject."
      : "Prefer real-photo layouts; mark each photo slot's ideal subject in its alt text.",
  ].join(" ");

  let out = `# ${b.name}: ${b.kind}\n`;
  out += line("About", b.about);
  out += line("Audience", b.audience);
  out += line("Goals", b.goals);
  out += `Language: ${b.language}. Tone: ${b.tone} (${d.typography.character}). Mode: ${b.mode}.\n`;
  out += `Brand colour: ${b.color}${m.colors?.length ? `; extra: ${m.colors.join(", ")}` : ""}. Default type: ${d.typography.heading === d.typography.body ? d.typography.heading : `${d.typography.heading} / ${d.typography.body}`}; radius ${d.style.radius}; density ${d.style.density}${m.ref && fidelity !== "loose" ? " (the reference's feel wins where it differs)" : ""}.\n`;
  out += `Pages:\n${pages}\n`;
  out += line("Offer", d.services);
  out += line("Features", b.features);
  out += contact.length ? `Contact (use exactly, invent nothing else): ${contact.join("; ")}\n` : "";
  out += line("Notes", b.notes);
  if (m.existing?.trim()) out += `Existing content (reuse, keep facts exactly):\n<content>\n${clip(m.existing.trim(), 6000)}\n</content>\n`;
  if (m.assetNotes?.length) out += `Assets (exact paths):\n${m.assetNotes.join("\n")}\n`;
  out += `Images: ${imageRule}\n`;
  if (m.ref) {
    out += `\nReference: "${m.ref.name}"${m.ref.creator ? ` by ${m.ref.creator}` : ""} (${m.ref.url}). ${FIDELITY[fidelity]}\n`;
    if (m.analysis) for (const [k, label] of ANALYSIS_LABELS) {
      const v = (m.analysis[k] ?? "").trim();
      if (v && !/^not clear/i.test(v)) out += `- ${label}: ${clip(v.replace(/\s+/g, " "), 240)}\n`;
    }
  }
  return out;
}

/** Rough token count (about 4 characters per token for English prompts). */
export const approxTokens = (s: string) => Math.ceil(s.length / 4);
