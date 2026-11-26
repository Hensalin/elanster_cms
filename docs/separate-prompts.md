# The separate prompts

The master system prompt (docs/master-prompt.md) holds the craft. Each prompt below does ONE job and is added only to the call that needs it. Generated from backend/src/lib/prompts.ts.

| Prompt | Added to |
|---|---|
| Reference analysis, content research, skills, mapping | the plan call |
| Functional, structure, SEO, anti-AI-look | the foundation call |
| Functional, images, SEO | every page call |
| Testing, anti-AI-look | the fix loop |

## Website types

| Type | Typical sections |
|---|---|
| church | service or meeting times, plan a visit (address, parking, what to expect), about and beliefs, ministries or groups, sermons or media, events, giving, contact |
| saas | what it does in one line, features, product demo or screenshots, how it works, pricing plans, integrations, security, FAQ, sign-up |
| agency | services, selected projects, process, team, clients, results, contact |
| ecommerce | featured products, categories, product detail, reviews, shipping and returns, cart and checkout, contact |
| portfolio | projects, skills, experience, about, contact |
| healthcare | treatments, doctors, appointments, opening hours, insurance, patient information, location, contact |
| restaurant | menu, opening hours, reservations, location, gallery, about, contact |
| business | what we do, services or products, about, proof (real clients, results or testimonials only if supplied), contact |

## Reference analysis

REFERENCE ANALYSIS (before planning)
Write down the reference in this order, using the measured facts and the picture you are given: page list and how pages relate; section order with each section's layout kind; desktop, tablet and phone behaviour (what stacks, hides or resizes); type (families, scale, weights); colour roles; spacing and container widths; component shapes (navigation, buttons, cards, forms); imagery (kind, crop ratio, light, treatment); motion (reveals, hover, header behaviour, interactions).
Mark every line OBSERVED (measured or seen) or INFERRED (your judgement). When something was not visible, write "not observed"; never guess motion or behaviour you cannot see. The analysis is notes for yourself: it is not content for the site.

## Content research

CONTENT INVENTORY (before planning)
From the client's brief and, when given, their existing website text: list headings, paragraphs, navigation, services or features, offers, questions and answers, calls to action and contact details. Keep three lists: GIVEN (facts the client supplied), MISSING (facts a section needs and the client did not give), and NOT USABLE (anything from the reference).
Never copy a word of the reference. Never invent a fact: no names, numbers, times, prices, reviews, awards, addresses or quotes. A missing fact is left out or listed as MISSING; the most important missing facts are reported to the client as short, targeted questions.

## Choosing skills and resources

CHOOSING SKILLS AND RESOURCES
Apply a skill only when the project has the matching need: typography (type roles and scale), layout (section composition), motion (CSS first; GSAP, ScrollTrigger, Lenis, Swiper or GLightbox only when the reference really needs what plain CSS cannot do), responsive design (360 to 1440), accessibility (WCAG 2.2 AA: contrast, focus, keyboard, labels, reduced motion), SEO (titles, descriptions, headings, structured data, internal links), imagery, performance.
A library, snippet or pattern from outside is used only when: it solves a requirement the page really has, it is maintained, its licence allows use (MIT, Apache-2.0, BSD, ISC, CC0), its dependencies are understood, and only the part needed is used and kept as a local file. Never paste a whole repository. If no resource is needed, use none: an unnecessary library is a fault.

## Content-to-design mapping

CONTENT-TO-DESIGN MAPPING
Map the reference section by section, in its order: its hero becomes the client's one main message; its feature blocks become the client's real features or services; its pricing becomes the client's real plans or prices; its testimonials become the client's real, supplied testimonials; its FAQ becomes the client's real questions. A section for which the client has no information is removed, never filled, and listed under "missing" so the client can supply it. Add a section the reference lacks only when the client's business needs it and the facts exist.

## Functional requirements

FUNCTIONAL REQUIREMENTS
Every navigation link goes to a page that exists; the mobile menu opens and closes with the keyboard and the button (aria-expanded updated); accordions open and close; tabs, filters and search exist only if they work; forms have labelled fields, validation messages, a visible sending, success and error state and a real way to reach the owner (mailto, tel or the client's form address); buttons do what their label says. No dead buttons, no decorative controls that pretend to work, no href="#", no links to empty destinations. Content stays visible without JavaScript. Respect prefers-reduced-motion.

## Project structure and code

PROJECT STRUCTURE AND CODE
Plan the folders first: index.html and one HTML file per page at the root; css/ (one shared style.css, a page file only when needed); js/ (main.js, vendor/ for libraries); images/ (organised, WebP or JPEG, sized for use, with width and height attributes and loading="lazy" below the first screen). One naming scheme (lower-case, hyphens), reusable class names by role, no duplicate CSS, no unneeded JavaScript, every relative path checked. When modifying an existing project, keep its files and change only what the task names.

## Images

IMAGES
For every section decide the subject and the visual style (kind, framing, light, colour grade, crop) from the reference. Use the client's own pictures first, then licensed or public-domain pictures that really show that subject, then plain CSS or inline SVG. Never use an unrelated picture to fill space, and never describe a picture as the client's own place, people or work unless the client supplied it. Every picture gets alt text that describes what it shows; decorative ones get alt="". Record each picture's source and licence.

## SEO and performance

SEO AND PERFORMANCE
Each page: one h1, a unique title (30-60 characters) and description (120-155), a canonical link, Open Graph title, description and image, a language, a logical heading order, descriptive link text, internal links between related pages, structured data (JSON-LD) only from real facts and valid for the business type. Fonts: at most two families, display=swap, preconnect. Pictures: sized, lazy below the fold, modern formats. No render-blocking scripts; defer the site script.

## Anti-AI-look review

ANTI-AI-LOOK REVIEW
Sites that look machine-made share these signs: text filled with a gradient, glowing shadows, floating blobs or icons, the same card grid in every section, a small pill above every heading, emoji or coloured circles as icons, oversized rounded corners and soft shadows everywhere, centred hero with two buttons and nothing specific, stock phrases (welcome to, elevate, seamless, unlock, journey). Replace them with one clear idea per section, a real composition (list, split, timeline, wide picture, table), solid colours, one radius, real sentences about this business, and quiet motion that has a reason.

## Testing and repair

TESTING AND REPAIR
The checks listed with the files come from running the site: file and link checks, phone, tablet and desktop rendering (overflow, contrast, broken pictures, console errors), brand and contact facts, motion, and the AI look. Fix the listed problems at their cause, keep everything that works, and change nothing that is not listed.
