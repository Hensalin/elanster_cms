import type { Ref } from "./framerrefs";
import { isProductIndex, parseProductIndex } from "./productindex";
import { hasTheme, themeRules } from "./clienttheme";
import { buildDesign, type Brief } from "./aibrief";
import { facts } from "./clonerewrite";
import { kitCatalog } from "./motionkit";
import { catalogText } from "./techcatalog";
import { siteTypeOf } from "./prompts";

/* "Build like Claude": the ONE big prompt the long agent works from, written the way a person writes a good brief for Claude (the reference to study, the content to
   use, the theme, the animations, the pictures, the code, the checks). It is made from what the person chose and typed in the CMS, shown to them before the build so
   they can read and change it, and then handed to the agent (claudebuild.ts), which has tools to open both websites in a real browser, write files, look at its own
   result and fix it. The measured facts of the reference are added at build time (they need the browser), below whatever the person edited. */

/** How the agent reads a product index (docs/product-index-template.md): which part fills which kind of reference section, and what sample data is for. */
export const INDEX_RULES = `THE CLIENT'S PRODUCT INDEX (their own facts under fixed headings; your main source: read all of it before the component map)
- Fill the reference's sections by kind: 1 Identity -> hero heading, lead and buttons; 2 Audience -> problem or "why us" sections; 3 Features -> feature grids, cards around a mock-up, marquees of names; 4 How it works -> step rows and steppers; 5 Roles or plans -> pricing layouts (plans with their real prices, or roles with what each can and cannot do); 6 Trust and safety -> security bands; 7 Screens -> the phones, dashboards and floating cards you build in code; 8 Proof -> testimonials, logos and stats ONLY when filled in, otherwise swap those slots; 9 FAQ -> accordions; 10 Extra content -> integrations, templates, languages, team, news; 11 Contact and 12 Brand -> footer, actions and colours.
- 13 SAMPLE DATA is only for names, records and figures INSIDE mock-ups marked Sample view. Never state a sample value as a fact in your own sentences.
- An empty section of the index means the client has nothing for it: never fill it with invented content.`;

export type ClaudePromptInput ={ ref: Ref; brief: Brief; existing?: string; clientSite?: string; ownImages?: string[]; hasLogo?: boolean; screens?: number };

const list = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

export function buildClaudePrompt(i: ClaudePromptInput): string {
  const { ref, brief: b } = i; const d = buildDesign(b); const type = siteTypeOf(b.kind);
  const refUrl = ref.preview && /^https:\/\//i.test(ref.preview) ? ref.preview : ref.url;
  const pages = d.pages.map((p) => `- ${p.title} → ${p.file}`).join("\n");
  const closeness = b.fidelity === "loose" ? "Take only its mood: pacing, spacing and the kind of motion. Your own layout is fine." : b.fidelity === "inspired" ? "Keep its layout, section rhythm and animation style; colours and type are the client's." : "Follow its layout, spacing, section rhythm, type scale and animation behaviour closely; colours, fonts and every word are the client's.";
  // the client's own theme from their product index (section 12): exact colour tokens, type, shape and motion that win over the reference
  const theme = i.existing && isProductIndex(i.existing) ? parseProductIndex(i.existing).index.theme : null;
  const themeBlock = hasTheme(theme) ? `\n${themeRules(theme)}\n` : "";
  const images = b.imageStyle === "illustrations" ? "Use drawn illustrations (inline SVG you write) in one consistent style." : b.imageStyle === "photos" ? "Use real photographs." : "Use the same kind of imagery the reference uses (photos, product screens, illustrations), with the client's own subject.";

  return `TASK: Build a complete website for ${b.name} in the design and animation style of the reference ${ref.name}.

Reference website (design and animation ONLY): ${refUrl}
Content source: the client's details below${i.clientSite ? ` and their current website ${i.clientSite}` : ""}.
Build a new, standalone HTML/CSS/JavaScript website. Use ${ref.name} only for layout, rhythm and animation. Use ${b.name}'s own content, colours and identity. Never rebuild the reference itself and never reuse its words, names, numbers, logos or pictures.

STEP 1 - STUDY BOTH WEBSITES FIRST (with your tools, before writing any file)
1. look_at_reference at the top, then scrolled down step by step to the bottom (desktop 1440), and once at phone width (390). For each section write down: its job, layout, type sizes, spacing, the pictures or product screens it shows, and what MOVES (entrances, staggered text, masks, parallax, sticky or pinned parts, marquees, hovers, accordions, tabs).
2. ${i.clientSite ? `read_client_page on ${i.clientSite} and the pages its menu links to: purpose, headings, services or features, calls to action, contact details, tone.` : "There is no current website of the client to read. Take the STRUCTURE from the reference (its sections, their order, its layouts and animations) and fill it ONLY with the client's details below; they are the only source of facts."}
3. The BLUEPRINT OF THE REFERENCE (below, under MEASURED) lists every section with its components. Before any file, write a COMPONENT MAP: one line per reference component, "S<n> <component> -> <the client content that goes in it>", covering the label above each heading, the heading pattern (keep the reference's two-tone or accent words, with the client's own words in them), every card of every repeated group, every mock-up and floating card (rebuild them in HTML/CSS with the client's own data), every control (tabs, toggles, accordions, marquees) and the motion. A reference section's shape may carry different content: a plan list with ticks and crosses can become roles and what each role may do; three step cards can become the client's three steps. Where the client gives more than the reference has room for, add a section in the same design language. Then a short plan, section by section: which reference section it follows, which client content fills it, which animation it gets. KEEP EVERY REFERENCE SECTION AND ITS DESIGN (layout, motion, place in the page rhythm). When the client has no content for a section's original job, SWAP THE CONTENT, NOT THE DESIGN: fill the same layout with real client content that fits its shape. For example: testimonial cards -> the client's features, benefits or answers to visitors' worries as cards; a customer-logo strip -> a strip of their feature, service or integration names; a stats row -> plain facts with their own words (free plan for up to 5 people, $12 per user); a security band -> their promises or limits (cancel any time, CSV export); a changelog or blog list -> steps to get started or FAQs; a team grid -> what the client does, step by step. The new heading and words must describe the new content honestly (never "What our customers say" over features). Remove a section only when nothing in the facts fits it, and name it in your summary.
If something cannot be opened or seen, say so; never describe it as checked.

STEP 2 - THE CLIENT'S THEME (not the template's)
${hasTheme(theme) ? "- The client gave their own theme (below): it replaces the default palette, type and shape. Where a line of it is empty, follow the reference." : `- Brand colour ${b.color} is the main accent (buttons, links, highlights, active states). Neutrals: background ${d.palette.background}, surface ${d.palette.surface}, text ${d.palette.text}, muted ${d.palette.muted}, border ${d.palette.border}. ${b.mode} mode. Add no other hue unless the client's own website uses it.
- Type: headings ${d.typography.heading}; body ${d.typography.body} (${d.typography.character}). Corner radius ${d.style.radius}, shadows ${d.style.shadow}, spacing ${d.style.density}.`}
- THE CLIENT'S OWN STYLE WINS: when their current website (CLIENT FACTS, or read_client_page, which also reports its fonts, colours and button shape) has its own fonts, colours, gradients or button shapes, use those instead of the defaults above. The no-AI-look rules below are about choices the client did not make; never remove the client's own brand style.
- ${closeness}
- Premium and intentional: strong hierarchy, generous spacing, careful alignment, one consistent system of colours, borders, radii and shadows. Not a generic template and no AI look: ${hasTheme(theme) ? "no decoration the client's theme and the reference do not have (their own colours and gradients are never 'AI look')" : "no purple-blue gradients, no glowing blobs"}, no emoji icons, no gradient text, no "Unlock / Elevate / Seamless" wording.
${themeBlock}
STEP 3 - ANIMATION (meaningful, coordinated with the story, never in the way)
${hasTheme(theme) && (theme.motion.use.length || theme.motion.never.length || /none/i.test(theme.motion.overall)) ? (theme.motion.only ? "The client's theme (STEP 2) lists the ONLY motion to use: it decides. Use the reference only for WHERE each effect goes." : "Use every effect the client's theme (STEP 2) lists and none it forbids; keep the reference's other motion where it fits.") : "Match what the reference really does."} Choose from: hero text revealed word by word or line by line; sections and cards entering in a stagger; picture reveals with clip-path masks; pictures scaling or moving with the scroll; parallax layers; sticky sections whose content changes with the scroll; animated feature cards and overlapping layouts; button and navigation hover states; counters or marquees ONLY for real content; FAQ accordion; smooth anchor scrolling; a short intro only if it helps.
- add_motion_kit gives ready, tested modules (call it first and read what it returns):
${kitCatalog()}
- add_library can add these local libraries (use only what you need):
${catalogText()}
- Everything must respect prefers-reduced-motion, and the page must be complete and readable with no JavaScript.

STEP 4 - CONTENT (the client's only)
- Use only the facts below${i.clientSite ? " and what read_client_page returns" : ""}. Keep their meaning; you may shorten, reorder and format them for the design.
- Never invent features, prices, numbers, testimonials, customers, logos, awards, names, dates or addresses. A section whose original kind of content is missing keeps its design and carries other real content instead (STEP 1.3); it is not filled with invented quotes, logos or numbers.
- Values shown INSIDE the client's own product screens (room codes, counts of users or listeners, names in a demo) are sample values: use them only inside a "Sample view", never as facts in your own sentences.
- If the client's content contradicts itself (two different numbers for the same thing), use the one their own FAQ or main heading states, and name the conflict in your final report.
- Their current website's text was read as it appears on screen, so it repeats lists and contains menu words; use the meaning, not the noise.
- Pages to build (one HTML file each, linked from the menu):
${pages}
- This is a ${type.id} website; sections such a site usually has: ${type.sections}. Use them only where the facts exist.

STEP 5 - PICTURES AND THE PRODUCT SCREEN
- ${images}
- ${i.hasLogo ? "The client's logo is images/logo.* : use it in the header and footer." : `There is no logo file: set "${b.name}" in type as the logo.`}
- ${i.ownImages?.length ? `The client's own photos are already in the site: ${i.ownImages.join(", ")}. Use them first.` : "The client gave no photos of their own."} find_photos can add free licensed photos for a subject; never show a stranger as the client's team, customer or building.
- ${type.id === "saas" || /dashboard|app|platform|software|tool/i.test(`${b.kind} ${b.services} ${b.features.join(" ")}`) ? `Build the client's PRODUCT SCREEN (dashboard) IN CODE with HTML and CSS, the way the reference shows its product: their real feature names (${(b.features.length ? b.features : list(b.services)).slice(0, 8).join(", ") || "from the facts"}), realistic layout (sidebar, list, timeline, chart drawn with CSS or SVG), and gentle animation (rows arriving, a bar filling, a status changing). Put class="ui-sample" on its outer box and a small visible label "Sample view": every number or name inside it is an example, never a claim.` : "Where the reference shows a product screen or a diagram, draw the client's own equivalent in code (HTML/CSS/SVG) instead of a picture, with only their real names in it."}
${i.screens ? `- ${i.screens} screenshot(s) of the client's own screens are attached to this task: follow their layout for the product screen.` : ""}

STEP 6 - CODE
- Plain HTML5, CSS3 and vanilla JavaScript. Files: ${d.pages.map((p) => p.file).join(", ")}, css/style.css, js/script.js, images/. No React, no build step, no external scripts (libraries come only from add_library). The only outside stylesheet allowed is a Google Fonts link.
- Semantic HTML, one h1 per page, ordered headings, alt text, labels on controls, visible focus states, keyboard use, a working phone menu, no sideways scrolling at 360px, lazy-loaded pictures below the first screen.
- Every link and button works (pages, #anchors, mailto:, tel:). Forms open an email to ${b.email || "the client's email"}${b.email ? "" : " (or are left out)"}.

STEP 7 - CHECK YOUR WORK LIKE A PERSON (at least two rounds)
1. run_checks and test_behaviour; fix every fail.
2. read_blueprint of the site, then compare_sections for EVERY pair in your component map (desktop 1440, and phone 390 for the hero and two more). Each time name the differences in composition, components, spacing, type and motion, and fix the biggest ones first. A section of the reference with no partner in your site is a gap: build it or say why not.
3. Repeat until the site matches the reference's quality and every section is checked. Do not claim something works unless a tool showed it.
Finish with a short report: the component map as built (reference section -> your section), animations used, each section whose content was swapped (what the reference showed there and what you put instead), any section removed and why, anything you could not check.

CLIENT FACTS
${facts(b, "")}${i.existing?.trim() ? `\n\n${isProductIndex(i.existing) ? INDEX_RULES : "THE CLIENT'S EXISTING CONTENT (their own words; use it, keep its meaning)"}\n${i.existing.trim().slice(0, 40_000)}` : ""}`;
}
