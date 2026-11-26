# Workflow audit: form → clone → AI edit → draft → publish

A senior review of the whole flow as it stands. Evidence comes from your real draft (`dede410d…`, the Emanu copy), the other drafts in the database, timing runs on real demos (Emanu, Faith Community, Holy Church), and a read of the code. Nothing here was changed while writing it.

**Verdict (as written).** The idea works and the pieces are sound, but the product is not yet reliable. Three things make it unsafe to ship to clients as is: the copy leaves the reference's own phone, email and links in the page; the long-running work does not fit the hosting (Vercel); and there is no automated test suite, so every fix so far was checked by throwaway scripts that are not in the repo.

## Progress since this audit (26 Nov 2026)

| Finding | Status now | What was actually done |
| --- | --- | --- |
| C1 — reference contacts | **Fixed** | Server-side `contactbind.ts` binds `tel:`, `mailto:`, WhatsApp, maps, socials, forms, visible contact text and JSON-LD from the brief, removes unsupplied social icons and fails a check when a reference contact survives. Wired into clone, fresh build, redesign and polish; covered by 5 tests. |
| C4 — no tests | **Fixed** | `npm test` runs 9 tests in `backend/tests` (contact binding, brand colour, contrast). Lint, typecheck and production builds pass; lint still has unrelated legacy errors in other files. |
| H8 — no rendered check | **Fixed where a browser exists** | `rendercheck.ts` serves the draft locally, opens it in headless Chrome/Edge at 390/768/1440 px through DevTools, checks sideways scrolling, computed text contrast, broken pictures, JS errors and blank pages, and returns screenshots. A "Rendered check" button is in Full check. Servers without a browser report "not available" instead of failing silently. |
| Brand colour / dark-on-dark | **Fixed** | `brand.ts` parses colours, enforces the client's named variables and main accent, and checks contrast; wired into all build paths and the Full check. Covered by 4 tests. |
| Provider failures | **Improved** | `ai.ts` prefers Claude when an Anthropic key is set, uses a smaller tier for small jobs, and falls back to the other configured provider on busy/quota/503. Anthropic with a real key has **not** been exercised end to end yet. |

Still open from the original audit: C2 (serverless size/time limits), C3 (licence and creator-picture policy), H1 (CSS background pictures), H2 (heavy editor), H3 (silent automatic repair/fill), H4 (photo moderation), H5 (checkpoints and one structured plan), H6 (copyability score), H7 (text outside text nodes), H9 (external dependencies), and all M findings. The rendered check is on-demand, not automatic, so it does not slow down every draft load and does not pretend to work on hosting without a browser.

## 1. The flow today

1. Form (5 steps, about 25 fields, optional old-website reader, logo, photos, colour).
2. Copy: fetch up to 40 pages, stylesheets, scripts, pictures and fonts of the demo; clean ads, pop-ups, trackers; fetch what is still missing.
3. AI edit (about 8 to 12 AI calls): plan pages, rewrite texts in batches, rewrite picture descriptions and labels, vary repeated sentences; then (no AI) menu clean-up, name/logo/titles, invented-stats removal, colour swap, pictures, phone safety, motion.
4. Draft: click editor, Pages tab, Full check, History, repair and fill-picture banners.
5. Publish to GitHub.

## 2. Findings, most serious first

### Critical

**C1. The reference's own contact details stay in the page (verified).** On your real draft the visible text was rewritten, but `tel:123456789`, `mailto:info@domainname.com`, a YouTube link from the creator, and a contact form with `action="#"` are still there. The form's phone and email are only used inside paragraphs of text, never in the links. **WhatsApp is never read at all** (it is not in the facts sent to the AI). Social links, map embeds and the form target are not bound to the brief either. A visitor can tap a number that is not the church's.
*Fix:* a deterministic "contact binding" step after the rewrite: set every `tel:`, `mailto:`, WhatsApp, social link, map embed and form action from the brief; remove social icons the client did not supply; make the form a working mail link or remove it. Then a check that fails if any `tel:`/`mailto:`/social address is not one from the brief.

**C2. Hosting does not fit the work (code evidence).** The backend deploys to Vercel (`vercel.json`). The copy takes 3 to 9 minutes; jobs live in server memory (fine on one machine, lost between serverless calls); a draft is 20 to 60 MB of JSON, but a serverless response or request body is limited to about 4.5 MB; the form posts up to 6 photos plus a logo as base64 (up to about 20 MB). The editor loads the whole draft on every page load.
*Fix:* store files in object storage (Supabase Storage) instead of one JSON column; send pictures as uploads; give the editor a file list and fetch files on demand; run copies in a worker (a queue table plus a long-running worker, or Vercel's background functions), with progress in the database.

**C3. Licensing and legal risk.** The tool copies a template's HTML, CSS, scripts, pictures and fonts (a purchased ThemeForest or Webflow template is licensed to the buyer, not to the agency's clients), and the typed demo address lets an admin copy any public site. Published drafts can contain the creator's pictures.
*Fix:* a licence checkbox ("I own or bought this template for this client") stored with the draft; creator pictures replaced by default (client's photos, then safe online photos), never published as is; only references with a stated licence; an audit trail (who copied what, when).

**C4. No automated tests in the repo (fixed — see progress above).** `package.json` has no `test` script; the 60+ checks written during this work live in a temporary folder. The next change can break page management, the rewrite or the cleaner without anyone knowing.
*Fix:* move the scripts into `backend/tests` (Vitest), add fixtures (small fake reference sites), run them in CI before every deploy.

### High

**H1. The creator's pictures remain where they are CSS backgrounds (verified).** Your draft still has 22 stylesheet pictures and 8 inline-style backgrounds from the creator. Only `<img>` tags are replaced, so hero and card backgrounds are still the creator's. Text baked into pictures is never touched.
*Fix:* treat background images as picture slots (find them in CSS and inline styles, size them, replace them); flag pictures that contain text or a logo.

**H2. The editor is heavy.** Drafts are 20 to 36 MB; the preview rebuilds a document of that size on every change; five server calls re-read the whole draft after each edit (sections, pages, full check twice, blank pictures).
*Fix:* serve files by URL (preview from real URLs, not `data:`); one combined "status" call, debounced; incremental checks.

**H3. Automatic changes on opening a draft.** Opening a draft can start a repair (fetches the creator's site) and a picture fill (calls the photo search) and saves them as History steps without asking. It is surprising, repeats on every open, and calls outside services.
*Fix:* do these once, at creation, and record them in the draft's `source`; elsewhere show a button, not an automatic action.

**H4. Photo safety is only a text heuristic.** Photos are accepted by title and tags; nothing looks at the picture. A wrong tag still passes (and one earlier batch did show an inappropriate picture).
*Fix:* a vision moderation pass on every online photo before use (the AI service can classify it), a curated allow-list of sources for churches, a visible "review these pictures" step, and never auto-fill without it.

**H5. The AI design is slow and fragile.** 8 to 12 calls per copy, each with a large system prompt, took about 9 minutes on a 160-text site; a cut-off reply silently produced 0 changes until it was fixed; nothing is saved part-way, so a failure at minute 8 loses everything; Gemini overload (503) is handled only by simple retries.
*Fix:* one plan call that returns structured JSON for the whole site, checkpoints saved to the draft after each phase, resume from the last checkpoint, token and time logging, a smaller prompt per call.

**H6. Not every site is copyable and the product does not say so.** Builder sites (Nucleus, Wix, Framer apps) have no real menu in the page code, load their content with scripts, and give poor copies (menu showed the logo twice; stylesheets were hundreds of KB inline). 135 of 309 church references have no demo at all and 108 are launcher-only.
*Fix:* a "copy score" before offering the copy (has a menu, has local styles, has enough text, no app shell), with a clear message and the design-from-scratch path when it is low.

**H7. Text outside normal text nodes is never rewritten.** Counters in `data-*` attributes, rotating text in scripts, structured data (JSON-LD), SVG text, `::before { content }` text, form messages written by scripts, and the alt text of images that are CSS backgrounds are all left as the reference wrote them.
*Fix:* extend extraction to those places; regenerate JSON-LD from the brief; scan scripts for string literals that look like content.

**H8. No rendered check (fixed where a browser exists — see progress above).** Every "check" reads the files; none renders the site. Broken JavaScript, horizontal overflow, text that no longer fits, console errors and missing pictures are only found by a person.
*Fix:* a headless render (Playwright) at 390, 768 and 1440 pixels in the Full check: overflow, console errors, broken images, screenshots saved with the draft.

**H9. The copy depends on the creator.** Platform scripts (Framer, Webflow) stay on the creator's servers, hotlinked fonts and some pictures remain external. If the creator removes a file, the client's site breaks.
*Fix:* a "self-contained" check that lists external dependencies, and a publish warning for them.

### Medium

**M1. Jobs cannot be cancelled, resumed or listed.** A closed tab loses the link to a running copy; a server restart loses the job. *Fix:* a `jobs` table and a "Drafts in progress" list with cancel.
**M2. The form asks a lot and does not show what it will use.** Fields like audience, goals, features, mode and image style barely affect the copy, and WhatsApp is ignored. *Fix:* a summary before starting ("we will use…, still missing…"), and remove fields that change nothing.
**M3. Page names and addresses from builder sites are awkward** (`index-2-html.html`). *Fix:* normalise addresses when pages are planned; add redirects.
**M4. Copies have no sitemap, robots file or structured data.** *Fix:* generate them from the brief at publish time.
**M5. History stores whole file lists per version.** 20 versions already use 25 MB; with 20 MB drafts a full history would be several hundred MB. *Fix:* store differences, or only changed files.
**M6. Language and direction are not enforced** (right-to-left, time formats). *Fix:* a language check and an RTL pass.
**M7. Prompt injection.** The old-website reader and pasted content go straight into prompts. A page that says "ignore your instructions…" could steer the rewrite. *Fix:* wrap external text in data tags with an instruction to treat it as data, cap lengths, and check outputs for the injected phrases.
**M8. No observability.** No record of AI errors, durations, tokens or cost per copy. *Fix:* a small log table and a cost estimate shown before starting.
**M9. Privacy.** Imported old-site data and briefs stay in drafts and history forever. *Fix:* a delete/expire policy and a clear consent note on the "Read my website" box.

## 3. What already works well
Page management with History; the menu, link and branding clean-up on sites with a normal menu; the missing-pages completion for AI-built sites; the safe-photo title filter; the job runner with progress; the repair of missing files; the prompt and its rules.

## 4. How to make it work: the order I would do it
1. **Week 1, safety and correctness:** C1 (contact binding and its check), C3 (licence box and creator-picture policy), H4 (photo moderation), H3 (no silent changes), M7 (prompt injection guard).
2. **Week 2, quality gates:** C4 (tests in the repo and CI), H8 (rendered check), H1 (background pictures), H7 (text outside text nodes).
3. **Weeks 3 to 4, production architecture:** C2 (storage, uploads, worker, jobs table), H2 (light editor), M5 (History diffs), M1 (job list and cancel).
4. **Then product polish:** H6 (copy score), H5 (one structured plan call with checkpoints), M2 (summary before start), M4, M8.

## 5. The ideal flow in one view
Form (with a summary of what will be used and what is missing) → licence confirmation → copyability score → copy in a worker with checkpoints → contact and brand binding (deterministic) → AI rewrite from one structured plan → pictures (client's, then moderated online ones) → rendered check at three widths with screenshots → a review screen (changes, missing facts, pictures to approve) → draft → publish with a dependency and licence check.
