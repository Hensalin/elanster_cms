import type { Scan, MotionRow } from "./refscan";
import type { Check } from "./sitecheck";

/* The easy way to find what a generated site lacks: measure the reference and the generated site in the same real browser, the same way, and compare the numbers. Each difference
   becomes a gap with a severity, what the reference has, what this site has, and what to do about it. The gaps are written into the build notes and the report, and the serious
   ones go to the fix step as problems to correct, so the AI is told "the reference has 10 sections and 16 drawn surfaces, this site has 4 and 1" instead of being asked to
   "make it closer". A gap is only ever closed with the client's own content: where the client has nothing for a section, leaving it out is correct. */

export type Gap = { id: string; severity: "high" | "medium" | "low"; what: string; ref: string; mine: string; fix: string };

const isLabel = (f: Scan["families"][number]) => /mono|code|courier|consolas/i.test(f.family) || (f.count > 3 && f.upper / f.count > 0.6);
const sum = (rows: MotionRow[], k: "moving") => rows.reduce((n, r) => n + r[k], 0);
const px = (s?: string) => parseFloat(s ?? "") || 0;

export function compareScans(ref: Scan, mine: Scan, refRows: MotionRow[] = [], mineRows: MotionRow[] = []): Gap[] {
  const g: Gap[] = [];
  const add = (x: Gap) => g.push(x);

  // sections: how many, and the light and dark rhythm
  const rs = ref.blocks.length, ms = mine.blocks.length;
  if (rs >= 4 && ms < rs * 0.6) add({ id: "sections", severity: ms < rs * 0.4 ? "high" : "medium", what: "Fewer sections than the reference", ref: `${rs} sections`, mine: `${ms} sections`, fix: "Add the reference's kinds of section (a use-case or audience section, a features row, pricing, questions, a closing call) wherever the client's own content supports them. Where the client has nothing for a section's original job, keep its layout and fill it with other real client content that fits (features as cards, service names as a strip, plain facts as a row); remove it only when nothing fits, and say so in the report." });
  const rd = ref.blocks.filter((b) => b.dark).length, md = mine.blocks.filter((b) => b.dark).length;
  if (rd > 0 && md < Math.min(rd, 1)) add({ id: "dark-bands", severity: "medium", what: "No dark band where the reference alternates light and dark", ref: `${rd} dark section(s) of ${rs}`, mine: `${md} of ${ms}`, fix: "Put one or two sections on the dark ground (class ui-dark) to match the reference's light and dark rhythm." });
  if (ref.height > 0 && mine.height < ref.height * 0.5) add({ id: "height", severity: "medium", what: "A much shorter page", ref: `${ref.height}px tall`, mine: `${mine.height}px tall`, fix: "The page has far less to scroll through. Give each section the room and the product screen the reference gives it." });

  // fonts: the label style, the heading size and tracking
  const rl = ref.families.filter(isLabel), ml = mine.families.filter(isLabel);
  if (rl.length && !ml.length) add({ id: "label-font", severity: "high", what: "The reference's small monospace or uppercase label style is missing", ref: rl.map((f) => `${f.family} ${f.size}`).join(", "), mine: "none", fix: "Use a second font for small labels, tags, buttons and navigation (class ui-mono) as measured on the reference." });
  if (ref.h1 && mine.h1) {
    const a = px(ref.h1.size), b = px(mine.h1.size);
    if (a && Math.abs(a - b) / a > 0.2) add({ id: "heading-size", severity: "low", what: "A different main heading size", ref: `${ref.h1.size}`, mine: `${mine.h1.size}`, fix: "Set the main heading size close to the reference's." });
    if (ref.h1.family !== mine.h1.family && !/inter|geist|helvetica|arial|system/i.test(`${ref.h1.family} ${mine.h1.family}`)) add({ id: "heading-font", severity: "low", what: "A different heading typeface", ref: ref.h1.family, mine: mine.h1.family, fix: "Pick the closest Google font to the reference's heading face." });
  }

  // drawn surfaces and animation
  if (ref.canvases.length >= 3 && mine.canvases.length === 0) add({ id: "canvases", severity: "high", what: "No drawn or animated surfaces where the reference has many", ref: `${ref.canvases.length} canvases`, mine: "none", fix: "Add the hero art (kit module art) and animated product screens (typing, flow, spark, dots)." });
  else if (ref.canvases.length >= 4 && mine.canvases.length < ref.canvases.length * 0.25) add({ id: "canvases", severity: "medium", what: "Far fewer drawn or animated surfaces", ref: `${ref.canvases.length} canvases`, mine: `${mine.canvases.length}`, fix: "Animate more of the product screens (kit modules typing, flow, spark, dots, art)." });
  if (ref.styled >= 200 && mine.styled + mine.anim < ref.styled * 0.05) add({ id: "script-animation", severity: "high", what: "Far less animation driven by script", ref: `${ref.styled} elements animated by script`, mine: `${mine.styled} by script, ${mine.anim} by CSS animation`, fix: "Add staggered entrances (data-reveal with data-delay on headings, lede, buttons and each card), and animate the product screens when they scroll into view." });
  const rm = sum(refRows, "moving"), mm = sum(mineRows, "moving");
  if (rm >= 20 && mm < rm * 0.25) add({ id: "scroll-motion", severity: "medium", what: "Less happens on screen while scrolling", ref: `${rm} elements moving across the sampled positions`, mine: `${mm}`, fix: "Make more elements respond to scroll: reveals, the sticky step list, bars and lines that draw when seen." });
  if (ref.sticky > 0 && mine.sticky === 0) add({ id: "sticky", severity: "medium", what: "Nothing sticks while scrolling", ref: `${ref.sticky} sticky part(s)`, mine: "none", fix: "Use the step list (kit module stepper) or a sticky header." });

  // pictures
  if (ref.pictures >= 8 && mine.pictures === 0) add({ id: "pictures", severity: "low", what: "No photographs or pictures", ref: `${ref.pictures} pictures`, mine: "none", fix: "Ask the client for photographs (team, customers, product in use). Do not use stock photos of people as the client's own." });

  const order = { high: 0, medium: 1, low: 2 } as const;
  return g.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** The serious gaps as problems the fix step can work on. */
export const gapChecks = (gaps: Gap[]): Check[] => gaps.filter((x) => x.severity !== "low").map((x) => ({ id: `compare-${x.id}`, group: "Design" as const, status: "warn" as const, label: `Differs from the reference: ${x.what}`, detail: `The reference has ${x.ref}; this site has ${x.mine}. ${x.fix}` }));

export const gapText = (gaps: Gap[]) => gaps.length ? gaps.map((x) => `- [${x.severity}] ${x.what}. Reference: ${x.ref}. This site: ${x.mine}. Fix: ${x.fix}`).join("\n") : "No measurable difference was found.";
