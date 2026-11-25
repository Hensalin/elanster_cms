# AI website generator + live editor — roadmap

Source: a pasted "master development prompt" asking for a full AI-first website
generator with a Figma/Framer/Webflow-grade live visual editor, prompt-based AI
editing, image generation, version history and export. This document turns that
into a realistic, ordered plan for *this* codebase — what already exists, what
the pasted prompt assumes that doesn't exist yet, and the order to build in.

Written 2026-11-24. Nothing in this document has been built yet; it is a plan,
not a status report.

## 1. What already exists here (don't rebuild this)

The codebase has more of the pasted prompt's foundation than the prompt assumes:

| Pasted-prompt stage | What's already built | Where |
|---|---|---|
| Stage 01 (start a project) | A simpler version: pick a Framer/Webflow/church reference, fill a one-screen brief (purpose, business name, description, logo, colours, images, pages) | [`frontend/src/app/(admin)/inspiration/[slug]/redesign`](../frontend/src/app/(admin)/inspiration/[slug]/redesign) |
| Stage 02 (reference analysis) | AI reads the reference's public page (HTML/CSS, not a screenshot) and writes structured design notes, cached per slug | [`backend/src/lib/inspiration.ts`](../backend/src/lib/inspiration.ts), `reference_analyses` table |
| Stage 05 (generation) | One-shot generation: brief + reference notes → Claude → static HTML/CSS/JS files, validated (no external scripts, no `eval`, must have `index.html`, size/file-count limits) | [`backend/src/lib/aisite.ts`](../backend/src/lib/aisite.ts) |
| Draft storage | Generated sites are saved as `site_drafts` rows (`files: {path, content}[]` JSON) before anything is published | `backend/src/db/schema.ts` → `siteDrafts` |
| Stage 08 (click text, edit it) — **for published sites** | Real, working feature: every page is parsed, every text node gets a stable key, edits are stored separately from the original file and re-applied into the real HTML on publish. This already covers headings, paragraphs, buttons, alt text, meta title/description | [`backend/src/lib/pagetexts.ts`](../backend/src/lib/pagetexts.ts), [`pagecontent.ts`](../backend/src/lib/pagecontent.ts), [`htmledit.ts`](../backend/src/lib/htmledit.ts) |
| Stage 11 (export / GitHub / deploy) | Already real: sites sync to a GitHub repo and publish from there | [`backend/src/lib/github.ts`](../backend/src/lib/github.ts), [`gitpublish.ts`](../backend/src/lib/gitpublish.ts), [`gitsync.ts`](../backend/src/lib/gitsync.ts), `GIT-PUBLISHING.md` |
| Template system | A separate, large template catalogue + visual customiser already exists (colours, fonts, section toggles) for template-based sites | `backend/templates/*`, `frontend/src/components/market/*` |

**Conclusion:** stages 1, 2, 5, half of 8, and 11 are mostly done or need extension,
not a rebuild. The real gaps are narrower than the pasted prompt implies.

## 2. What the pasted prompt assumes that doesn't exist

1. **No structured component model.** A generated site is a `{path, content}[]`
   array of raw file text, not a page/section/component tree. The existing
   text-editor (`pagetexts.ts`) works by re-parsing the HTML and matching text
   nodes by a stable key — a clever way to get editability *without* a component
   model. The pasted prompt's Stage 06 (click a component, see Typography/
   Colour/Spacing/Shadow controls in a right sidebar) needs more than text: it
   needs *elements* to be selectable and their CSS *properties* to be editable.
   That requires either:
   - (a) extending the same "parse + stable key" approach to style properties
     (inline style or a generated class), which fits the existing architecture, or
   - (b) moving to a real component/JSON representation, which is a much bigger
     rewrite and would also obsolete the template system's current approach.
   **Recommendation: (a).** It reuses `pagetexts.ts`'s proven approach and avoids
   a rewrite of the template system.
2. **No edit-before-first-publish flow.** The text editor only works on pages
   that are already synced from GitHub (`pages` table). A freshly generated
   `site_drafts` row has no equivalent yet — there's nowhere to click-edit a
   draft before it's ever been published.
3. **No AI *patch* mode.** `aisite.ts` only generates a whole site from scratch.
   There's no "take these existing files + this one instruction + change only
   the affected part" mode. This is Stage 07's core ask and is new work.
4. **No image replacement or AI image generation.** Nothing in the codebase
   generates or swaps images today.
5. **No version history / undo for drafts.** `site_drafts` stores only current
   files, no history. Undo/redo/restore is new work (need an append-only
   `site_draft_versions` table or similar).
6. **No live "component selected → property panel" UI.** The redesign flow is a
   form, not a 3-pane editor. This is new frontend work regardless of which
   backend approach is chosen.

## 3. Recommended phase order

Ordered by (value to you) ÷ (risk + effort), building on what exists first.

### Phase A — Make a draft click-editable before publish
Extend the existing text-editor mechanism (`pagetexts.ts` + `htmledit.ts`) so it
also works directly on a `site_drafts` row's in-memory files, not only on
GitHub-synced `pages`. Reuses ~80% of existing, working code. This alone turns
"AI generates once, done" into "AI generates, then you can click and fix any
text or image `alt`/`src` right there" — the single biggest everyday win.

### Phase B — Image replacement
Add an "upload replacement" / "pick from asset library" action on any `<img>`
found by the same scan `pagetexts.ts` already does for text. No AI generation
yet, just swap-in. Needs object storage (none configured yet — check what the
hosting target offers, e.g. S3-compatible bucket).

### Phase C — Style properties (colour, font, spacing) per element
Extend the stable-key approach from Phase A to a small, fixed set of CSS
properties (colour, background, font family/size/weight, padding, border-radius)
written back the same way text is. Keep the property list small and fixed
rather than "any CSS" — this keeps validation and the right-sidebar UI tractable.

### Phase D — AI prompt-based patch editing
New: an endpoint that takes (current files, one instruction) → Claude → a
*diff* (changed files only, or a smaller patch format), re-validated with the
existing `checkFiles` rules. Start with page-scoped prompts ("change this
section") before attempting whole-site prompts ("make it more premium") — the
whole-site case needs the AI to reason over multiple files at once, which costs
more and is harder to get right; ship the narrow case first and learn from it.

### Phase E — AI image generation
Hook an image model into the Phase B replacement flow as a second option
alongside upload. Depends on Phase B's storage already being in place.

### Phase F — Version history
Add an append-only version table for `site_drafts` (and later `pages`), with
undo/redo/restore in the editor UI. Needed for D and E to feel safe to use —
sequence it after the editing features exist, not before.

### Explicitly deferred / cut from the original prompt
- **Three.js, GSAP, Framer Motion as generation defaults** — keep the current
  "static HTML/CSS/JS, no external scripts" rule (it's a deliberate security
  boundary: `aisite.ts` already rejects outside `<script src>`s). Add animation
  libraries only if a specific template/generation need justifies the
  CSP/security review it would require.
- **Multi-tenant auth, rate limiting, sandboxed execution of generated code**
  — partially exists already (`auth.ts`, `ratelimit.ts`, `netguard.ts`,
  `sanitize.ts`); treat as "review and extend," not a new phase.
- **A from-scratch component-tree rewrite of the whole site representation**
  — rejected in favour of extending the existing parse-by-stable-key approach
  (see §2.1). Revisit only if Phase A–C prove the stable-key approach can't
  scale to full style editing.

## 4. Open questions before starting Phase A
- Object storage for uploaded/generated images: what's available in the
  deployment target (S3-compatible bucket, or something else)?
- How much of the AI patch-editing budget (Phase D) should be spent per edit —
  is a cost/latency ceiling needed per prompt?
- Should Phase A's draft editor share UI with the existing published-page text
  editor, or be a separate screen reusing the same backend logic?

## 5. Progress since this was written (2026-11-24, later the same day)

**Phase A is built.** Opening an AI draft (`/drafts/[id]`) now shows an "Edit
text" panel: every heading, paragraph, button and link found on the page is a
plain field, grouped with shared header/footer text, autosaving straight into
the draft's own files. See `backend/src/lib/draftfields.ts` and
`frontend/src/components/DraftTextEditor.tsx`. It reuses `pagetexts.ts` and
`htmledit.ts` exactly as §2.2 recommended — no new parsing logic, no
draft/published layering (a draft has no "live" copy to protect, so an edit
just is the draft's new text).

Alongside Phase A, the **pre-generation brief got materially better**, closing
a real gap the original roadmap didn't cover (Stage 01/03 in the original
pasted prompt — "ask better questions" — was out of scope for this document,
which started from Stage 02 onward):
- The redesign form now collects tone/style, light-or-dark, audience, goals,
  services, language, address, WhatsApp and social links — fields
  `aibrief.ts` already accepted but the form never sent.
- A new **"Ask AI for questions about this business"** step calls Claude once
  (`backend/src/lib/aiquestions.ts`) for 3–6 business-specific follow-up
  questions (service times for a church, cuisine for a restaurant, and so
  on), folded into the brief's free-text notes.
- The form is now a 5-step wizard (About → Taste → Content → Pages →
  Contact) instead of one long scroll, with real-time validation feedback.
- **Stock photos**: when the client gives no photos of their own, up to 4
  free, public-domain (CC0 — no key, no cost, no attribution required)
  photos matching the business now fill in automatically
  (`backend/src/lib/stockphotos.ts`), with a credits file for transparency.
  This directly answers §2.4 ("no image replacement... today") for the
  *generation-time* case; swapping an image after the fact (Phase B) is
  still not built.

## 6. "Prompt 01 — AI Research & Intelligence Engine" (pasted 2026-11-24)

A second pasted prompt asks for an agent that, before generating anything,
researches the business, its competitors' websites, design systems, SEO
keywords, licensed assets, *and* searches GitHub for relevant skills/
repositories to inspect and potentially reuse — producing ten `*.md` research
documents per project (`BUSINESS-RESEARCH.md`, `COMPETITOR-RESEARCH.md`, …).

**This is not being built now**, for reasons worth writing down rather than
just declining silently:
- **Scope.** This is a second, independent large system on top of everything
  in §1–§5 — not a step inside the existing flow. Ten research documents per
  *project*, competitor-site crawling, and a GitHub-repository evaluator
  (read README, licence, maintenance status, security posture per repo) are
  each their own feature.
- **Real risk, not just effort.** "Search GitHub for skills... inspect source
  code... never blindly install or execute a repository" is the prompt's own
  warning that this touches untrusted code discovery — exactly the kind of
  surface this project's own `netguard.ts`/`sanitize.ts` exist to be careful
  around. Crawling arbitrary competitor websites has the same shape as the
  SSRF concerns `netguard.ts` already guards against for simpler cases
  (`safeFetch`, `assertPublicUrl`); a general-purpose web/repo crawler is a
  much bigger version of that problem.
- **Unclear payoff vs. what already exists.** The reference-analysis feature
  (`inspiration.ts`) already does a *scoped, safe* version of "research a
  reference site" — one page, one trusted address from this app's own list,
  read through `safeFetch`. The stock-photo feature just built is a scoped,
  safe version of "image research." A full research engine would need to
  justify its much larger surface against those already-working, narrower
  tools.
- **If ever wanted, start much smaller:** a single "look up this business's
  likely competitors and summarise their site structure" button, built the
  same safe way `inspiration.ts` already reads one page at a time — not a
  crawler, not a GitHub-repository evaluator, not ten generated documents.
  That would be its own, separate, much smaller roadmap entry if asked for.

## 7. The flow described in plain words (2026-11-24) — and the one real gap in it

Asked separately from the pasted prompt, in plain words: *pick a template,
give it content, the AI turns that into a brief and generates the website,
then edit all the text/images, add sections and pick from about 5 style
options per section, then connect it to a GitHub repo.* Mapped against what
exists:

| Step | Status |
|---|---|
| Pick a template/reference | Built — the template gallery, "Use as Design Reference" |
| Give content | Built — the 5-step brief wizard (§5) |
| AI turns that into a brief + generates the site | Built — `aibrief.ts` → `aisite.ts` |
| Edit all the text | Built — Phase A (§5) |
| Edit images | **Not built** — Phase B in §3, still open |
| **Add a section, choosing from ~5 style variants** | **Not built — new, not in the original phase list at all** |
| Connect to a GitHub repo | Built — the publish flow (§1) |

The one piece with no existing foundation to extend was "add a section and
pick one of several style variants for it." That's a real, scoped, buildable
feature — closer in size to Phase B than to the research engine in §6 — but
it wasn't in the phase order above because it wasn't described until now.

**Phase B.5 — add a section — is now built.** A small library of real, hand-
built sections (`backend/src/lib/sections.ts`) — Testimonials, Pricing and
FAQ, 5 genuinely different layouts each (not five near-identical card grids:
e.g. Testimonials has a single-quote hero, a 3-card grid, a scroll row, a
photo+quote split, and a minimal divided list) — gets inserted into a draft
page's HTML right before `</main>` (`backend/src/lib/sectioninsert.ts`, using
the same parse-with-position-indices approach as `htmledit.ts`, not a regex
guess) via `PUT /api/v1/admin/drafts/[id]/sections`. The "Add a section" card
in the draft editor (`frontend/src/components/AddSection.tsx`) lets the
client pick a type and a variant for whichever page they're previewing; the
inserted section's placeholder copy is then edited the normal way, with
Phase A's text editor, which picks it up automatically on the next scan.
Every variant is inline-styled and built on the same CSS variable names
`aibrief.ts` already tells the generator to define (`--primary`,
`--surface`, `--border`, …, each with a plain fallback colour), so it adopts
whatever site it's dropped into instead of needing per-site styling.
Kept to 3 section types for now rather than every type a page might want —
easy to extend the library later (new entries in `sections.ts`) without
touching the insertion mechanism or the UI.

## 6. Progress 2026-11-25: master prompt + click-to-edit (Phase B, no storage needed)

**One master prompt** (`backend/src/lib/masterprompt.ts`) replaces PROMPT.md for the
reference redesign and for AI Create / AI change requests. Still one AI call. It folds in
the design skills (Anthropic frontend-design, Impeccable, Vercel guidelines, taste-skill,
unslop), the reference (with a new "How close to the reference?" choice: close /
inspired / loose), an anti-AI-slop list, image-style rules (new "Image style" choice),
copy rules and a self-check. Measured on a church brief: about 3,350 → 1,700 input
tokens (−49%), while carrying more rules; output is also asked to stay lean (shared
CSS/JS, no comments, no unused CSS). The old prompt is kept as `legacyPrompt()` in
`refbuild.ts` for comparison only.

**Click-to-edit in the draft preview** (AI drafts): click text and type; click a picture
(img, srcset, CSS background, or an image path used by JavaScript, e.g. a slider) and
upload a replacement, which is swapped everywhere the site uses it with correct relative
paths; click an inline vector to replace it with uploaded/pasted SVG (scripts, event
handlers and outside links are refused). No AI, instant. Files:
`backend/src/lib/draftassets.ts`, `PUT /api/v1/admin/drafts/[id]/asset`,
`frontend/src/components/DraftClickEdit.tsx`, `DraftPreview.tsx` (editable mode).
Pictures live inside the draft's own files (base64), so Phase B needed no object storage.

**Fixes found on the way:** "Ask AI to change something" sent every file, including
base64 photos, to the AI, which failed the file check for any draft with a logo or photos
and would have cost many tokens; it now sends text files only, and the draft keeps its
pictures when the AI's new files come back.

## 7. Progress 2026-11-25 (later): history, AI pictures, section styles, Framer-style insert

Run `npm run db:update` in `backend/` once first: it adds `site_drafts.history_seq` and the tables `site_draft_versions` and
`site_draft_blobs` (safe to run again). Without it, every draft change fails because the history code cannot write.

- **Version history (Phase F)**: `lib/drafthistory.ts`. Every change to an AI draft goes through `commitDraft()`, which saves the new state
  as a numbered version (the first change also saves the original). Undo, Redo and Restore move the draft between versions (`POST
  drafts/[id]/history`); a new change after an undo drops the undone steps; repeated text saves within 90 s are one version; the newest 30
  are kept; pictures are stored once per draft by hash. UI: `DraftHistory.tsx` (Ctrl/Cmd+Z, Ctrl/Cmd+Y when not typing in a field).
- **AI pictures (Phase E)**: `lib/aiimage.ts`, `POST drafts/[id]/image-ai`. Claude cannot draw, so it uses OpenAI (`OPENAI_API_KEY`) or
  Gemini's picture model (`GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL`). One picture (click a picture, "Make with AI") or all (up to 6, never the
  logo), placed everywhere the old one was used. 24 pictures per person per hour. The Gemini model name is a default that could not be
  checked against the live service; change `GEMINI_IMAGE_MODEL` if it answers 404.
- **4 styles per section**: `lib/sectionstyles.ts`, `drafts/[id]/styles`. One AI call makes 3 other layouts of one section; all four are
  compared on the real page (`DraftStyles.tsx`); the chosen one replaces the section (and the identical section on other pages, such as a
  shared header). Each style's CSS is forced under its own class and stored in a marked block in the site stylesheet; unused blocks are
  removed. Unsafe markup (scripts, handlers, outside addresses) is dropped. 20 requests per person per hour.
- **Insert, like Framer's Elements panel**: `AddSection.tsx`, `lib/elements.ts`, `lib/sections.ts`, `drafts/[id]/sections`. Hovering the
  line between two sections in the preview shows "+ Add section"; the picker has Elements (Media: picture, YouTube, Vimeo, Spotify,
  SoundCloud, Apple Music, Apple Podcasts; Social links; Buttons; Utility: divider, spacer) and Sections (8 types, with live previews).
  New blocks go right after the chosen section (above the footer if that was chosen). Embeds accept only addresses from the named services
  and are rebuilt into that service's own embed address. Social links and buttons ask for the person's own addresses; every link must be
  http(s), mailto, tel or inside the site.
- **Not built**: Framer's right-hand style inspector (link, size, stack/grid layout, gap, padding, effects); the Icons, Shaders, Forms,
  Interactive and Creative groups; dropping an element inside a section at an exact spot (blocks are added between sections).

## 8. Progress 2026-11-25 (evening): skills prompt, reference detection, one editor panel

- **Skills prompt** (`backend/src/lib/skills.ts`, used by `masterprompt.ts`): the system prompt of the single generation call now carries every skill area, in order:
  design (Anthropic frontend-design, Impeccable), reference clone, anti-AI-slop (Impeccable "refuse" list, 56 UNSLOP rules, taste-skill), craft and Vercel
  interface rules, responsive, text/copy (taste-skill copy layer: bans, tells, buttons, headings, voice), visitor pain points, self-review. About 5,000 tokens;
  it never changes between requests, so Claude's prompt cache is used (`ai.ts`, `cache_control`). Edit a layer in `skills.ts` to change what every site follows.
  UNSLOP is CC-BY-4.0 and is credited inside the prompt; check the other repositories' licences before redistributing their text.
- **Why sites still looked AI-made** (found while checking): the old brief forced a generic page plan into every home page (trust-strip, testimonials,
  services-overview), handed the AI generic system font stacks and a palette derived from one colour, and told it to write [bracket] placeholders. All three
  removed. The AI now gets a fact sheet instead (what it is, visitors' worries with answers, what is true here, limits, offer, notes).
- **Reference detection** (`lib/refdesign.ts`): reads the reference's live demo page and up to four stylesheets and reports real fonts, colours (by use),
  colour variables, h1/h2/body sizes, corner radii, container widths and section structure (structure only, never words). No AI tokens; cached 6 hours.
- **Wizard**: three new optional questions (visitor worries, what is true here, what you are not); Enter never starts generation, only "Create my website".
- **Editor panel** (`DraftInspector.tsx`, `drafts/[id]/element`): one click selects (coloured box) and the panel shows only what fits: text (words, link, colour, size,
  weight, alignment), picture (upload or AI, library of the site's pictures), icon (replace, recolour), video (address), block/section (background, corners, ask the
  AI about just this section, 4 styles, move up/down, delete, add after). Tabs: Edit, Page, History. Added blocks use the site's own colour variables (`lib/sitetokens.ts`).
- **Tested end to end** in a browser with the real screens against an in-memory stand-in for the backend (same library code): select, colour, size, link (and a refused
  `javascript:` link), library picture, move + undo, add social links after a section, 4 styles, AI on one section, delete + undo, words, icon colour, video address,
  select parent / whole section. The AI itself and live reference sites were not exercised (a stand-in AI and a local fake page were used).

## 9. Skills prompt now covers every skill area

`backend/src/lib/skills.ts` holds 21 layers (about 10,600 tokens, cached after the first request): role, design, reference clone, reading a reference, typography, colour, layout and spacing, page sections, imagery and icons, motion, effects and 3D (no libraries), anti-AI-slop, craft, responsive, accessibility, SEO and performance, forms and edge cases, copy, pain points, self-review, design review. Rules that the CMS cannot honour (sitemap, share image, invented contact address, WebGL) were left out on purpose.

## 10. Page management and "copy the whole site, then make it mine"

- **Pages tab** in the draft editor (`DraftPages.tsx`, `lib/pagemanager.ts`, `drafts/[id]/pages`): the page list is read from the draft's files. Add a page (blank, text, about, services, contact, FAQ, gallery, people, or a copy of another page) with an automatic address, optional menu entry and draft/publish choice; change title, address (every link is rewritten), description, search and sharing details; duplicate; hide as a draft; reorder; add or remove menu entries without deleting the page; delete with a "what links here" question. Pictures are never deleted with a page; unused ones are listed and cleared only on request.
- **Remove / Duplicate** for any selected element (button, picture, card, FAQ entry, menu item, social link) in the Edit panel (`lib/elementremove.ts`, `element` route ops `remove` and `duplicate`); a link can be pointed at one of the site's pages from a list.
- **Publish changes** for an already published draft (`drafts/[id]/republish`): dry-run summary, one commit; deletes only files the draft itself published; refuses to overwrite files changed in the repository since the last publish unless confirmed. Not yet tested against real GitHub.
- **Copy and rewrite** (`lib/clonerewrite.ts`, `inspiration/[slug]/clone` with a brief): the reference's demo is copied, every text is rewritten from the client's brief by the AI using the skill layers (copy, anti-slop, SEO, typography), every photograph is replaced (client photos, stock photos, or plain frames), the brand colour is applied when asked, and the copy is made safe for phones. The wizard has a "How should it start?" choice and can read the words from an old HTML file.

## 11. Lively animation, the client's own HTML file, and the full check

- **Animation is a central skill layer** (`skills.ts`, "Motion and animation"): a motion system for every generated site (load sequence, varied staggered scroll reveals that stay visible without JavaScript, ambient hero motion, parallax, counters, header behaviour, micro-interactions), up to two extra effects, hand-written only. Copies keep the reference's own animation.
- **The client's own HTML file** (wizard): its fonts, colours, spacing and section layout are read (`refdesign.ts` `detectFromFiles`) and become "the client's own look" in the master prompt; or the file itself is the starting point ("Use my own HTML file as the design") and goes through the same rewrite as a copied reference.
- **Full check** (Page tab, `DraftCheck.tsx`, `drafts/[id]/polish`, `lib/sitecheck.ts`): pages, links and pictures, phones, animation and template leftovers counted from the files with no AI; one button corrects texts against the saved brief and makes the site phone-safe; for AI-built sites a second button loads the complete polish prompt (skills, latest rules, phones, animation, and last a strict content-fit pass).
- The follow-up questions now ask about every page the client chose (blog, events, giving…) and about facts that would otherwise stay empty.
