# Product index: how the CMS gets "Claude-level" content from one file

Claude made a rich site because it read the product (the git repo) before designing. The CMS form gives about ten short answers.
The **product index** (`docs/product-index-template.md`, example: `docs/product-index-example-daily-devotionals.md`) is one file that
holds what Claude learned from the repo. The person uploads it in the form; the build reads it like a fact sheet.

## 1. Which reference sections each part of the index can fill

| Index part | Fills reference sections like | Example (CoinCraft → Daily Devotionals) |
|---|---|---|
| 1 Identity | hero heading, lead, buttons, meta title | "Rooted in His Word…", See the dashboard / Sign in |
| 2 Audience (pains, different, not) | problem band, "why us", FAQ intro | pains → calendar section ("Know what is ready and what is missing") |
| 3 Features | features grid, cards around a phone, marquee of names | 6 cards around the tilted phone; marquee band |
| 4 How it works | "3 steps" row, stepper, timeline | "Three gentle steps" |
| 5 Roles or plans | pricing table, plan switcher, comparison | pricing layout → roles with ticks and crosses |
| 6 Trust and safety | security band, "data protected" cards | "Your content, fully protected" |
| 7 Screens | hero phone, floating cards, dashboard mock-ups | editor home, calendar ring, reader view |
| 8 Proof | testimonials, logo strip, stats row | empty → those slots are swapped, never invented |
| 9 FAQ | accordion | 8 questions |
| 10 Extra content | integrations ring, templates, languages, team, blog | tools around the phone; templates in the testimonial slot |
| 11 Contact | footer, contact page, forms | — |
| 12 Brand | colours, fonts | brown #8b4a2b, Inter Tight |
| 13 Sample data | numbers and names inside mock-ups only (labelled "Sample view") | 128 published, Perfect Peace (EN) … |

## 2. Gaps when the index is the only input, and the solution for each

| # | Gap | Why it matters | Solution |
|---|---|---|---|
| 1 | Nobody wants to write a long file from zero | An empty or half index gives a thin site again | **Draft the index for them**: from the form answers, the old website, pasted text, docs or a repo link, the AI writes a first index; the person only corrects it. |
| 2 | The index does not know which reference was chosen | Content may not match the reference's slots (e.g. reference has pricing, index has none) | **Slot check** before building: blueprint × index → list each reference section as *filled*, *swap* (with the proposed swap) or *missing*. Missing slots become 1-click questions. |
| 3 | Facts and sample values get mixed | The AI may print "128 devotions published" as a real claim | Section 13 is the only source for mock-up values; the check (`finalverify`) already exempts `.ui-sample` boxes and flags the same figure elsewhere. |
| 4 | The index is free text | Headings renamed or merged → facts lost | **Parser with fixed headings** (## 1–13, ### per item) that turns the file into structured data; unknown headings go to "extra"; the CMS shows what it understood before building. |
| 5 | The index says what screens show, not how they look | Mock-ups may look generic | Allow **screenshots per screen** (already: "Screenshots to look at"); the index names each screen so the AI can match picture and description. |
| 6 | The form and the index can disagree | Two different emails, colours or prices | **The index fills the form** (name, about, contacts, colour); a conflict is shown to the person, never decided silently. |
| 7 | The index goes stale | A site built later shows old features | Store the index **per client in the CMS**, with a "last updated" date; every redesign reuses it; editing it is one click. |
| 8 | Proof is the weakest part for new products | Testimonial/logo/stat slots are empty | Slot swaps (already in the prompt) + a question "Do you have a quote you may publish?" — never invented. |
| 9 | Large indexes | Over 40,000 characters, or many screens | Keep the full index in the task (Claude-size context); if longer, send sections 1–9 in full and summarise 10–13. |
| 10 | No index at all | Form-only users still get a thin site | Gap 1's drafting runs on whatever exists (form + old site + web research on the industry for structure ideas, marked as research, never as facts). |

## 3. Build order
1. Parser for the index file + upload in the form (fills the form fields, shows what was understood). 
2. Slot check against the reference blueprint + questions for missing slots.
3. "Draft my index" from form, old website, pasted docs or a repo link.
4. Per-client storage and reuse.
