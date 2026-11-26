/* The separate prompts of the website generator. The master system prompt (skills.ts) holds the craft; each prompt below owns ONE job and is added only to the
   call that does that job, so no single prompt grows without limit. They are universal: the skills' church examples apply to whatever the client's business is,
   and SITE_TYPES says which sections that kind of site needs. Prompts can only instruct. What the code really verifies (links, files, contrast, rendering,
   brand colour, contacts, AI look) is listed in docs/spec-coverage.md. */

export type SiteType = { id: string; match: RegExp; sections: string };

export const SITE_TYPES: SiteType[] = [
  { id: "church", match: /church|parish|chapel|ministry|mosque|temple|synagogue|congregation|fellowship/i, sections: "service or meeting times, plan a visit (address, parking, what to expect), about and beliefs, ministries or groups, sermons or media, events, giving, contact" },
  { id: "saas", match: /saas|software|app\b|platform|startup|api|tool/i, sections: "what it does in one line, features, product demo or screenshots, how it works, pricing plans, integrations, security, FAQ, sign-up" },
  { id: "agency", match: /agency|studio|consult|marketing|design firm|creative/i, sections: "services, selected projects, process, team, clients, results, contact" },
  { id: "ecommerce", match: /shop|store|ecommerce|e-commerce|retail|boutique|products?/i, sections: "featured products, categories, product detail, reviews, shipping and returns, cart and checkout, contact" },
  { id: "portfolio", match: /portfolio|freelanc|photograph|artist|developer|designer|personal/i, sections: "projects, skills, experience, about, contact" },
  { id: "healthcare", match: /clinic|doctor|dental|dentist|health|medical|therapy|hospital|care/i, sections: "treatments, doctors, appointments, opening hours, insurance, patient information, location, contact" },
  { id: "restaurant", match: /restaurant|cafe|café|bar\b|bakery|catering|food/i, sections: "menu, opening hours, reservations, location, gallery, about, contact" },
  { id: "business", match: /./, sections: "what we do, services or products, about, proof (real clients, results or testimonials only if supplied), contact" },
];
export const siteTypeOf = (kind: string | undefined): SiteType => SITE_TYPES.find((t) => t.match.test(kind ?? "")) ?? SITE_TYPES[SITE_TYPES.length - 1];

/** Reference analysis: what the model reads from the reference, and how it records it. */
export const REFERENCE_ANALYSIS = `REFERENCE ANALYSIS (before planning)
Write down the reference in this order, using the measured facts and the picture you are given: page list and how pages relate; section order with each section's layout kind; desktop, tablet and phone behaviour (what stacks, hides or resizes); type (families, scale, weights); colour roles; spacing and container widths; component shapes (navigation, buttons, cards, forms); imagery (kind, crop ratio, light, treatment); motion (reveals, hover, header behaviour, interactions).
Mark every line OBSERVED (measured or seen) or INFERRED (your judgement). When something was not visible, write "not observed"; never guess motion or behaviour you cannot see. The analysis is notes for yourself: it is not content for the site.`;

/** Customer content: inventory, gaps, and the wall between the reference's words and the client's facts. */
export const CONTENT_RESEARCH = `CONTENT INVENTORY (before planning)
From the client's brief and, when given, their existing website text: list headings, paragraphs, navigation, services or features, offers, questions and answers, calls to action and contact details. Keep three lists: GIVEN (facts the client supplied), MISSING (facts a section needs and the client did not give), and NOT USABLE (anything from the reference).
Never copy a word of the reference. Never invent a fact: no names, numbers, times, prices, reviews, awards, addresses or quotes. A missing fact is left out or listed as MISSING; the most important missing facts are reported to the client as short, targeted questions.`;

/** How the model chooses skills and resources instead of applying all of them. */
export const DESIGN_SKILLS = `CHOOSING SKILLS AND RESOURCES
Apply a skill only when the project has the matching need: typography (type roles and scale), layout (section composition), motion (CSS first; GSAP, ScrollTrigger, Lenis, Swiper or GLightbox only when the reference really needs what plain CSS cannot do), responsive design (360 to 1440), accessibility (WCAG 2.2 AA: contrast, focus, keyboard, labels, reduced motion), SEO (titles, descriptions, headings, structured data, internal links), imagery, performance.
A library, snippet or pattern from outside is used only when: it solves a requirement the page really has, it is maintained, its licence allows use (MIT, Apache-2.0, BSD, ISC, CC0), its dependencies are understood, and only the part needed is used and kept as a local file. Never paste a whole repository. If no resource is needed, use none: an unnecessary library is a fault.`;

/** Mapping the client's content onto the reference's structure. */
export const CONTENT_MAPPING = `CONTENT-TO-DESIGN MAPPING
Map the reference section by section, in its order: its hero becomes the client's one main message; its feature blocks become the client's real features or services; its pricing becomes the client's real plans or prices; its testimonials become the client's real, supplied testimonials; its FAQ becomes the client's real questions. A section for which the client has no information is removed, never filled, and listed under "missing" so the client can supply it. Add a section the reference lacks only when the client's business needs it and the facts exist.`;

/** What every control and page must really do. */
export const FUNCTIONAL = `FUNCTIONAL REQUIREMENTS
Every navigation link goes to a page that exists; the mobile menu opens and closes with the keyboard and the button (aria-expanded updated); accordions open and close; tabs, filters and search exist only if they work; forms have labelled fields, validation messages, a visible sending, success and error state and a real way to reach the owner (mailto, tel or the client's form address); buttons do what their label says. No dead buttons, no decorative controls that pretend to work, no href="#", no links to empty destinations. A form shows only the states its real submission method supports; never show a success message for something that was not sent. Content stays visible without JavaScript. Respect prefers-reduced-motion.`;

/** Files, structure and code quality. */
export const ARCHITECTURE = `PROJECT STRUCTURE AND CODE
Plan the folders first: index.html and one HTML file per page at the root; css/ (one shared style.css, a page file only when needed); js/ (main.js, vendor/ for libraries); images/ (organised, WebP or JPEG, sized for use, with width and height attributes and loading="lazy" below the first screen). One naming scheme (lower-case, hyphens), reusable class names by role, no duplicate CSS, no unneeded JavaScript, every relative path checked. When modifying an existing project, keep its files and change only what the task names. Write the favicon as a file (favicon.svg, linked from every page); never put a raw < or > inside an attribute value (a data address must be URL-encoded), because many page parsers stop at the first > and leak the rest onto the page as text.`;

/** Pictures: subject, source, treatment, honesty. */
export const IMAGES = `IMAGES
For every section decide the subject and the visual style (kind, framing, light, colour grade, crop) from the reference. Use the client's own pictures first, then licensed or public-domain pictures that really show that subject, then plain CSS or inline SVG. Never use an unrelated picture to fill space, and never describe a picture as the client's own place, people or work unless the client supplied it. Every picture gets alt text that describes what it shows; decorative ones get alt="". Record each picture's source and licence.`;

/** SEO and performance. */
export const SEO_PERFORMANCE = `SEO AND PERFORMANCE
Each page: one h1, a unique title (30-60 characters) and description (120-155), a canonical link, Open Graph title, description and image, a language, a logical heading order, descriptive link text, internal links between related pages, structured data (JSON-LD) only from real facts and valid for the business type. Fonts: at most two families, display=swap, preconnect. Pictures: sized, lazy below the fold, modern formats. No render-blocking scripts; defer the site script.`;

/** The anti-AI-slop review: used by the fix loop. */
export const ANTI_SLOP = `ANTI-AI-LOOK REVIEW
Sites that look machine-made share these signs: text filled with a gradient, glowing shadows, floating blobs or icons, the same card grid in every section, a small pill above every heading, emoji or coloured circles as icons, oversized rounded corners and soft shadows everywhere, centred hero with two buttons and nothing specific, stock phrases (welcome to, elevate, seamless, unlock, journey). Replace them with one clear idea per section, a real composition (list, split, timeline, wide picture, table), solid colours, one radius, real sentences about this business, and quiet motion that has a reason.`;

/** Testing: what the repair pass is told to look at (the checks themselves run in code). */
export const TESTING = `TESTING AND REPAIR
The checks listed with the files come from running the site: file and link checks, phone, tablet and desktop rendering (overflow, contrast, broken pictures, console errors), brand and contact facts, motion, and the AI look. Fix the listed problems at their cause, keep everything that works, and change nothing that is not listed.`;

/** One line added to the plan prompt so the model reports what it could not fill. */
export const MISSING_RULE = `Add a top-level "missing":[...] array: short, specific questions for facts a planned or removed section needs and the brief did not give (for example "What are your opening hours?"), at most 8. For every section of the reference that you leave out because the client gave no content for it, include one question that names exactly what to supply (for example "Give 3 customer quotes with name, role and company, to build a customer stories section" or "Give 5 questions with their answers, to build a questions section").`;

export const SECTION_HINT = (t: SiteType) => `This is a ${t.id} website. Typical sections for this kind of site: ${t.sections}. Use them as a menu to choose from, never as a checklist: a section appears only when the client has real content for it and the reference's structure makes room for it.`;

/** Decided in the plan, before any code: what kind of thing is being built, and what static files can honestly do. */
export const OUTPUT_TYPE = `OUTPUT TYPE (decide first, report it as "output_type")
Classify the request as marketing_website, interactive_frontend_prototype or web_application. Static HTML, CSS and JavaScript can do the front end: layout, navigation, menus, accordions, tabs, sliders, client-side validation, animation. Sign-in and registration, payments, user dashboards, database reads and writes, AI API calls, server-side search and secure form submission need a backend or an outside service. For those: build the interface only, never simulate a finished backend operation (no fake login, fake payment, fake "message sent"), never put a secret key or credential in a front-end file, and list each one in "integrations" as not configured. Set "backend_required" to true when the request needs one. A contact form with no configured destination uses mailto or tel links, or is left out.`;

/** How many pages, and what the facts about the business are allowed to be based on. */
export const PAGE_COUNT = `HOW MANY PAGES
Choose one page or several from the content the client really has and the reference's structure. A common page (Services, Work, About, Contact) is created only when there is real content for it; a page with one paragraph belongs on the home page as a section. The client's own page list is followed when they gave one.`;

export const SOURCES = `FACT SOURCES
Every business fact you use has a source: the customer's brief, an uploaded document, the customer's existing website, or a confirmed customer reply. A fact without a source is an assumption: list it under "assumptions" and do not state it on the site. Reference content is never a source of business facts.`;

export const EXISTING_PROJECT = `NEW OR EXISTING PROJECT
Say whether this is a new project or a change to an existing one. For an existing project keep its folder structure, its working features and its CMS requirements, and change only what the task names; never delete or rename a working file without saying why.`;

/** Added to the plan: the page must move with a reason, using the kit and libraries only where the design needs them. */
export const MOTION_PLAN = `MOTION PLAN
Plan how the site moves, from what the reference really does. Density matters: the reference animates almost every line and card (measured: over a thousand elements), so choose reveal AND stagger and plan to put stagger on every list, grid, card row and content block, not only on headings. Pick "motion" modules from the MOTION KIT list for what the design uses: stepper for a step-by-step product story with a sticky list, tabs to switch between product screens, filter for a list people can narrow, counters and bars only for figures the client gave, marquee for a strip of real names, reveal for entrances, parallax for one hero picture, header for a header that reacts. For product screens that move: typing for a chat or assistant screen, flow for a workflow or automation graph, spark for trends in stat cards, dots for a progress meter, orbit for an integrations visual, ruler for use-case tabs, art for a hero background when the reference has drawn art (it showed canvases), menu for a header with sub-menus. The page patterns ui-frame (hairline lines at the page edges), ui-dark (a dark band), ui-mono (small uppercase monospace labels) and ui-tag (a label chip) reproduce what the measurements show: use them where the reference's measured sections alternate light and dark, uses a monospace uppercase label style, or frames the page in lines. Choose libraries only for what the kit cannot do (chart for real charts in a dashboard, splitting for line or word reveals). Every moving part needs a reason; do not choose everything. Where the reference measurements list sections, plan the same number and order of sections that suit the client's content, and say which you left out and why.`;

/** Stock photo searches that fit the kind of client. A church gets church scenes; sites carried by product screens, products or the owner's own work get none (filler photos are what makes them look generic). */
export const photoQueries = (kind: string | undefined): string[] => {
  const id = siteTypeOf(kind).id; const k = (kind ?? "").replace(/\b(website|site|company|business)\b/gi, "").trim().slice(0, 40);
  switch (id) {
    case "church": return [`${k || "church"} interior`, `${k || "church"} congregation`, `${k || "church"} community gathering`, `${k || "church"} prayer`, `${k || "church"} children`, `${k || "church"} worship`];
    case "saas": case "ecommerce": case "portfolio": return [];
    case "agency": return ["design studio workspace", "creative team meeting", "designer desk sketches"];
    case "healthcare": return ["clinic reception", "doctor patient consultation", "medical team"];
    case "restaurant": return ["restaurant interior", "chef kitchen cooking", "food table sharing"];
    default: return ["small business team office", "office meeting table", "shop owner working"];
  }
};
