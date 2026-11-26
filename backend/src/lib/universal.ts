import { COMPOSITION, IMAGE_SOURCING, RESEARCH } from "./skillfixes";
import { ACCESSIBILITY, COLOUR, COPY, CRAFT, DESIGN, DESIGN_REVIEW, EFFECTS, FORMS_STATES, IMAGERY, LAYOUT, MOTION, READ_REFERENCE, REFERENCE, RESPONSIVE, ROLE, SECTIONS, SEO_PERF, SELF_REVIEW, SKILLS_SYSTEM, ANTI_SLOP, TYPOGRAPHY } from "./skills";
import { siteTypeOf } from "./prompts";

/* The master prompt (skills.ts) was written for churches. A church keeps it exactly as it is. Any other kind of client gets the same craft layers with the church
   wording replaced: church-only passages are swapped for the client's own kind of business (its sections from SITE_TYPES, its structured-data type), the
   remaining church words become "client", and one SUBJECT block at the top says what this client is. The craft (type, colour, layout, motion, accessibility,
   anti-slop, review) is identical. */

const SCHEMA: Record<string, string> = { church: "Church", saas: "SoftwareApplication (or Organization)", agency: "Organization", ecommerce: "Store (with Product only for real products)", portfolio: "Person", healthcare: "MedicalClinic (or Physician)", restaurant: "Restaurant", business: "LocalBusiness (or Organization)" };

const SWAPS: [string, string][] = [
  ["one specific church's website", "one specific client's website"],
  ["A Catholic parish, a campus ministry and a Pentecostal church must not look alike.", "Two businesses of the same kind must not look alike."],
  ["the service times as a live fact", "a key fact (hours, a price, a result) shown as a live fact"],
  ["(a service time or the place; otherwise a specific thing the church does)", "(hours, a price or the place; otherwise a specific service, deliverable or detail from the brief)"],
  ["one concrete fact (a service time, a place or a date) only when the brief gives one", "one concrete fact (a time, a place, a price or a date) only when the brief gives one"],
  ["The about section starts from a moment the brief gives (the day the doors opened, the first meeting), a timeline or questions,", "The about section explains the business's background, working approach, experience or reason for existing, using only facts the brief gives (a timeline or questions work),"],
  ['("Plan your visit", "Watch Sunday\'s service", "Send a prayer request")', '("Book a call", "See how it works", "Request a quote")'],
  ["(a Sunday running order, a week at a glance, a route)", "(a process in steps, a week at a glance, a route)"],
  ['("Baptist church on Mill Street, Leith")', '("Family dental clinic on Mill Street, Leith")'],
  ["(plain-spoken, reverent, youthful, reflective)", "(plain-spoken, formal, youthful, reflective)"],
  ["(event, ministry, person)", "(event, service, person)"],
  ["and the service time on the first screen", "and a key fact on the first screen"],
  ["long ministry names", "long names"],
  ["Violet only if the brief or denomination names it (Advent, Lent).", "Violet only if the brief names it."],
  ["or service times scrolling", "or key facts scrolling"],
  ["(an arched window, a hill line, rays of light, a leaf, a loaf and cup)", "(a simple line, a leaf, a wave, a grid mark)"],
  ['("Get started", "Come worship")', '("Get started", "Learn more")'],
  ["<!-- MISSING: service times, address, ... -->", "<!-- MISSING: opening hours, address, ... -->"],
];

const lineFilter = (text: string, starts: string[]) => text.split("\n").filter((l) => starts.some((s) => l.startsWith(s))).join("\n");

function genericSections(kind: string): string {
  const t = siteTypeOf(kind);
  return `PAGE SECTIONS AND PATTERNS (taste-skill sections, VoltAgent DESIGN.md set; the reference's own order wins where it conflicts)
- Plan first, silently: one line per section with its id, one idea, picture and composition; build only what the plan lists. This is a ${t.id} website. Sections that kind of site usually needs: ${t.sections}. Choose from them by the brief's real content and the reference's structure; drop any section the brief gives no facts for.
- Hero: it identifies the client's business and the audience it serves. Include a concrete fact only when the brief provides one; if none is available, use a specific service, deliverable or business detail instead. Never invent numbers, locations, clients or results. One main action with the same words in nav, hero and closing, linking to a real id, never #.
- Every section: one idea and a heading that names it. Details only as supplied: no invented prices, plans, names, awards, reviews, dates or numbers. A form or action posts to a real destination from the brief or is left out.
${lineFilter(SECTIONS, ["- Variety:", "- Proof appears"])}`;
}

const genericPain = `SKILL 7 - CUSTOMER PAIN POINTS
- The brief's pain points are what keeps a first-time customer from acting: the worries, questions and past bad experiences the client listed. Treat them as the spine of the page.
- Answer each one with a fact, a step or a proof from the brief; if the brief has no answer, leave the point out rather than inventing one.
- Name an enemy only as a habit or a category (for example an unclear price or a long wait), never the reader and never another business.
- Write in the customers' words from the brief, not in industry jargon, and keep a limit or an admission when the brief gives one: it is what makes the rest believable.`;

const neutral = (s: string) => s
  .replace(/Church specifics:[^\n]*/g, "Business specifics: opening hours, address, phone, names and prices only from the brief; the brief's own phrases for what it offers; concrete answers instead of boilerplate.")
  .replace(/schema\.org\/Church \(name, address, telephone, service times, sameAs\)/g, "schema.org/@@SCHEMA@@ (name, address, telephone, opening hours, sameAs)")
  .replace(/- Name each picture slot's subject[^\n]*/g, "- Name each picture slot's subject before placing it (what it shows, from the client's real world) and put it in a data-subject attribute and the file name (hero-storefront.jpg). Show a place, room, team or person only as a slot for the client's own photograph; never imply a famous landmark or a stranger's face belongs to this client.")
  .replace(/\bchurches\b/gi, "businesses").replace(/\bchurch's\b/gi, "client's").replace(/\bChurch\b/g, "Client").replace(/\bchurch\b/gi, "client");

/** Any prompt text written for churches, made fit for the client's kind of business with the same swaps the master prompt gets. A church gets it unchanged. */
export function forKind(text: string, kind: string | undefined): string {
  const t = siteTypeOf(kind); if (t.id === "church") return text;
  let s = text; for (const [a, b] of SWAPS) s = s.split(a).join(b);
  return neutral(s).replace(/@@SCHEMA@@/g, SCHEMA[t.id] ?? SCHEMA.business);
}
/** The pain-point skill for this kind of client (the church one speaks of visitors walking in). */
export const painFor = (kind: string | undefined, church: string) => (siteTypeOf(kind).id === "church" ? church : genericPain);

export function skillsFor(kind: string | undefined): string {
  const t = siteTypeOf(kind);
  if (t.id === "church") return SKILLS_SYSTEM;
  const layers = [ROLE, RESEARCH, DESIGN, REFERENCE, READ_REFERENCE, TYPOGRAPHY, COLOUR, LAYOUT, genericSections(kind ?? ""), COMPOSITION, IMAGERY, IMAGE_SOURCING, MOTION, EFFECTS, ANTI_SLOP, CRAFT, RESPONSIVE, ACCESSIBILITY, SEO_PERF, FORMS_STATES, COPY, genericPain, SELF_REVIEW, DESIGN_REVIEW];
  let s = layers.join("\n\n");
  for (const [a, b] of SWAPS) s = s.split(a).join(b);
  s = neutral(s).replace(/@@SCHEMA@@/g, SCHEMA[t.id] ?? SCHEMA.business);
  return `SUBJECT: this client is a ${t.id} business, NOT a church. Everything below is craft that applies to any website. Where an example mentions a church, read it as this client's own kind of business and ignore church-only examples, sections and vocabulary. Sections typical for this kind of site: ${t.sections}.\n\n${s}`;
}

/** Words that must not survive in a non-church master prompt (used by the test). */
export const CHURCH_ONLY = /parish|pastor|ministr|congregation|sanctuary|hymnal|sermon|worship|denomination|\bAdvent\b|\bLent\b|service time|baptis|hymn|first-timer|sunday|prayer|doors opened|plan your visit/i;
