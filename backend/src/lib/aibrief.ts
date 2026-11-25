import { z } from "zod";

/* AI Create, step 1: the client's answers become (a) design.json, a structured design brief with a palette, fonts and the page/section plan,
   and (b) PROMPT.md, the full instruction the AI builds the website from. Nothing here calls an AI, so it is free and predictable. */

const s = (n: number) => z.string().max(n).default("");
export const briefSchema = z.object({
  name: z.string().trim().min(2).max(80),
  kind: z.string().trim().min(2).max(80),
  about: z.string().trim().min(10).max(1200),
  audience: s(300),
  goals: z.array(z.string().max(60)).max(8).default([]),
  tone: z.string().max(30).default("Professional"),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#2563eb"),
  mode: z.enum(["Light", "Dark", "Auto"]).default("Light"),
  inspiration: s(400),
  pages: z.array(z.string().max(40)).min(1).max(10).default(["Home", "About", "Services", "Contact"]),
  services: s(1500),
  features: z.array(z.string().max(60)).max(12).default([]),
  phone: s(60), email: s(120), address: s(200), whatsapp: s(40), social: s(300),
  language: z.string().max(30).default("English"),
  notes: s(1200),
  // The fact sheet (masterprompt.ts / skills.ts, copy and pain-point skills): what the copy is built from instead of invention.
  pains: s(1200),      // what worries a first-time visitor, one per line, with the church's answer where it has one
  different: s(600),   // what is true here and not elsewhere
  limits: s(400),      // what the church is not, or does not do
  // Reference redesign only (masterprompt.ts): how closely to follow the reference, and which image style to use.
  fidelity: z.enum(["close", "inspired", "loose"]).default("close"),
  imageStyle: z.enum(["reference", "photos", "illustrations"]).default("reference"),
});
export type Brief = z.infer<typeof briefSchema>;

/* ---- colour helpers: one brand colour becomes a whole palette ---- */
const toHsl = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const l = (mx + mn) / 2; const d = mx - mn;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const h = d === 0 ? 0 : mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: sat, l };
};
const toHex = (h: number, sat: number, l: number) => {
  h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * sat; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
};

const FONTS: Record<string, { heading: string; body: string; note: string }> = {
  Professional: { heading: "Inter, system-ui, sans-serif", body: "Inter, system-ui, sans-serif", note: "clean sans-serif, confident weights" },
  Friendly: { heading: "ui-rounded, 'Nunito', system-ui, sans-serif", body: "ui-rounded, 'Nunito', system-ui, sans-serif", note: "rounded, warm and approachable" },
  Elegant: { heading: "ui-serif, Georgia, 'Times New Roman', serif", body: "Inter, system-ui, sans-serif", note: "serif headlines with a clean sans body" },
  Bold: { heading: "'Arial Black', Impact, system-ui, sans-serif", body: "Inter, system-ui, sans-serif", note: "heavy, high-contrast headlines" },
  Playful: { heading: "ui-rounded, 'Trebuchet MS', system-ui, sans-serif", body: "ui-rounded, 'Trebuchet MS', system-ui, sans-serif", note: "rounded, colourful, energetic" },
  Minimal: { heading: "Inter, system-ui, sans-serif", body: "Inter, system-ui, sans-serif", note: "light weights, lots of white space" },
};
const STYLE: Record<string, { radius: string; shadow: string; density: string }> = {
  Professional: { radius: "12px", shadow: "soft", density: "balanced" }, Friendly: { radius: "24px", shadow: "soft", density: "comfortable" },
  Elegant: { radius: "6px", shadow: "subtle", density: "airy" }, Bold: { radius: "0px", shadow: "hard offset", density: "tight" },
  Playful: { radius: "28px", shadow: "colourful", density: "comfortable" }, Minimal: { radius: "8px", shadow: "none", density: "airy" },
};
const PAGE_PLAN: Record<string, string[]> = {
  Home: ["hero", "trust-strip", "services-overview", "about-teaser", "testimonials", "cta"],
  About: ["page-header", "story", "values", "team", "cta"], Services: ["page-header", "services-detail", "process", "faq", "cta"],
  Pricing: ["page-header", "pricing-table", "faq", "cta"], Gallery: ["page-header", "gallery-grid", "cta"], Blog: ["page-header", "post-cards", "newsletter"],
  Contact: ["page-header", "contact-details", "contact-form-mailto", "map-link"], FAQ: ["page-header", "faq", "cta"],
  Team: ["page-header", "team-grid", "cta"], Testimonials: ["page-header", "testimonials", "cta"], Events: ["page-header", "events-list", "cta"],
};
const slug = (t: string) => (t.toLowerCase() === "home" ? "index" : t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page");

export function buildDesign(b: Brief) {
  const h = toHsl(b.color); const dark = b.mode === "Dark";
  const palette = {
    primary: b.color, secondary: toHex(h.h + 28, Math.min(h.s, .75), Math.min(Math.max(h.l, .45), .6)), accent: toHex(h.h + 180, .7, .55),
    background: dark ? "#0b0d14" : "#ffffff", surface: dark ? "#141824" : toHex(h.h, .25, .97), text: dark ? "#eef0f6" : "#101828", muted: dark ? "#9aa3b8" : "#667085",
    border: dark ? "#232a3d" : "#e4e7ec",
  };
  const font = FONTS[b.tone] ?? FONTS.Professional; const st = STYLE[b.tone] ?? STYLE.Professional;
  const wants = (f: string) => b.features.some((x) => x.toLowerCase().includes(f));
  const pages = b.pages.map((p) => {
    let sections = [...(PAGE_PLAN[p] ?? ["page-header", "content", "cta"])];
    if (!wants("testimonial")) sections = sections.filter((x) => x !== "testimonials" || p === "Testimonials");
    if (!wants("faq")) sections = sections.filter((x) => x !== "faq" || p === "FAQ");
    if (!wants("newsletter")) sections = sections.filter((x) => x !== "newsletter");
    return { title: p, file: slug(p) + ".html", sections };
  });
  return {
    version: 1, brand: { name: b.name, kind: b.kind, about: b.about, language: b.language },
    audience: b.audience, goals: b.goals, tone: b.tone,
    palette, mode: b.mode, typography: { heading: font.heading, body: font.body, character: font.note },
    style: { ...st, buttons: st.radius === "0px" ? "square with hard shadow" : "rounded", motion: "subtle scroll-reveal and hover transitions, respect prefers-reduced-motion" },
    pages, services: b.services.split(/\r?\n/).map((x) => x.trim()).filter(Boolean), features: b.features,
    contact: { phone: b.phone, email: b.email, address: b.address, whatsapp: b.whatsapp, social: b.social },
    inspiration: b.inspiration, notes: b.notes,
    seo: { titlePattern: `{Page} — ${b.name}`, description: `${b.name}: ${b.about.slice(0, 140)}` },
  };
}

export function buildPrompt(b: Brief, d = buildDesign(b)) {
  const list = (a: string[]) => (a.length ? a.map((x) => `- ${x}`).join("\n") : "- (none given, use your judgement)");
  return `# Build a website for ${b.name}

You are a senior web designer and front-end developer. Build a complete, production-quality, multi-page static website from this brief.

## The business
- **Name:** ${b.name}
- **Type:** ${b.kind}
- **About:** ${b.about}
- **Audience:** ${b.audience || "general visitors"}
- **Website language:** ${b.language}

## Goals of the website
${list(b.goals)}

## Brand & tone
- **Tone:** ${b.tone} (${d.typography.character})
- **Mode:** ${b.mode}${b.mode === "Auto" ? " (choose what suits the brand; support prefers-color-scheme if you like)" : ""}
- **Inspiration (style only, never copy a real site):** ${b.inspiration || "none given"}

## Design system (use exactly these as CSS variables)
| Token | Value |
|---|---|
${Object.entries(d.palette).map(([k, v]) => `| --${k} | ${v} |`).join("\n")}
- **Heading font:** ${d.typography.heading}
- **Body font:** ${d.typography.body}
- **Corner radius:** ${d.style.radius} · **Shadows:** ${d.style.shadow} · **Density:** ${d.style.density}
- **Motion:** ${d.style.motion}

## Pages and sections
${d.pages.map((p) => `### ${p.title} (\`${p.file}\`)\n${p.sections.map((x) => `- ${x}`).join("\n")}`).join("\n\n")}

## Services / offerings
${list(d.services)}

## Features requested
${list(b.features)}

## Contact details (use these exactly, never invent others)
- Phone: ${b.phone || "—"}
- Email: ${b.email || "—"}
- Address: ${b.address || "—"}
- WhatsApp: ${b.whatsapp || "—"}
- Social: ${b.social || "—"}

## Extra notes from the client
${b.notes || "None."}

## Make it look human-designed, not AI-generated
- Pick ONE strong concept for this brand and commit to it (for example editorial, brutalist, warm and crafted, calm and clinical, playful). Do not default to the usual hero, three cards, stats, testimonial, CTA template.
- Vary the layout from section to section: asymmetric splits, overlapping elements, large typographic moments, offset grids, full-bleed bands, timelines, step lists. Never repeat the same card grid twice.
- Typography does the heavy lifting: dramatic scale contrast, tight tracking on headlines, deliberate line lengths.
- Add real craft: custom inline-SVG shapes and icons that suit the brand, subtle grain or pattern, thoughtful spacing, hover states with personality. Avoid stock-looking purple gradients, glow blobs and glassmorphism unless the brand calls for them.
- Copy must sound like a person who knows this business wrote it: specific nouns, concrete details from the brief, short sentences. **Forbidden phrases:** "Designed with care, delivered with quality", "Welcome to", "We are passionate about", "cutting-edge", "seamless", "unlock", "elevate", "your trusted partner", "world-class", "solutions tailored to".
- Do not number cards "01 02 03" or add a decorative eyebrow label above every heading.

## Content rules
- Write real, specific, persuasive copy in ${b.language} for this business. **No lorem ipsum, no generic filler.**
- Do not invent facts that can be checked (awards, exact statistics, named clients, prices). If a number is needed, keep it modest and plausible or leave it out.
- Every page needs a clear primary call to action that serves the goals above.

## Technical requirements
- Plain **static HTML, CSS and JavaScript** only. No frameworks, no build step, no external scripts, no CDN libraries. Google Fonts links are not needed; use the font stacks above.
- Files: one HTML file per page (\`index.html\` is the home page), shared \`css/style.css\` and \`js/main.js\`. Relative links only.
- **No external images.** Use inline SVG, CSS gradients, patterns and shapes to create a rich, polished look. Make illustrations tasteful.
- Fully **responsive** (mobile first), accessible (semantic landmarks, alt text, focus states, sufficient contrast, keyboard-friendly menu), fast, and SEO-ready (unique \`<title>\`, meta description, Open Graph tags, one \`<h1>\` per page).
- Sticky header with mobile menu, footer with contact details and links to every page.
- Contact form: there is no server, so use a clear \`mailto:\` form or button${b.email ? ` to ${b.email}` : ""}${b.whatsapp ? " and a WhatsApp link" : ""}.
- Keep all visible text as plain text in the HTML (not generated by JavaScript) so it can be edited later in a CMS.
- Subtle scroll-reveal animations must never hide content if JavaScript fails.

## Output format
Return **only** the files, each exactly like this, and nothing else before or after:

=== FILE: index.html ===
(file content)
=== END FILE ===
`;
}
