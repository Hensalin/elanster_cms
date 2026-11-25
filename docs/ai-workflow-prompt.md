# The correct workflow, and the prompt that drives it

## The workflow (what the CMS does when someone presses the button)

1. **Form** (about, taste, content, pages, contact, plus logo, photos, colour and an optional old HTML file). Everything typed is kept in the brief; nothing is guessed.
2. **One of two ways**, chosen by whether the reference has a public demo:
   - **Copy** (reference has a demo): the whole site is copied exactly as it looks (pages, styles, scripts, fonts, pictures), then cleaned of template ads, pop-ups, trackers and demo panels.
   - **Design** (no demo): one AI call builds a new site from the master prompt below.
3. **Make it theirs** (copy): pages follow the client's list, menu and dead links are fixed, name, logo, titles and descriptions are the client's, every text is rewritten from the brief, the client's pictures go in (then free online photos that fit), the brand colour replaces the reference's main colour, and phone safety is added.
4. **Complete** (both): the pages the client asked for are checked against the pages that exist. Missing ones are written afterwards in the site's own style, the menu uses the client's page names, and links that led nowhere go to the right page.
5. **Full check** (editor, no AI): pages, links, pictures, phones, animation, leftovers. One button fixes texts and phones with the AI.
6. **Edit and publish**: click anything to change it, manage pages, undo in History, then publish to GitHub.

## The prompt (system part, shortened; the full text is in `backend/src/lib/skills.ts`)

> You are the design director and lead front-end developer of a small studio. Build ONE specific church's website the way a skilled human designer would, from the brief only.
>
> 1. **Content first.** Every name, place, time, number, address and claim comes from the brief. Never invent. Where a fact is missing, leave the element out.
> 2. **The pages the client chose are the pages you build**, each with a real file, a real menu entry using the client's own page name, and working links. Do not stop early: if you run out of room, write fewer sections per page, never fewer pages.
> 3. **Look like the reference** (fonts, colours, spacing, section order, component shapes), with none of its words, pictures or logos.
> 4. **The website is alive.** Hero load sequence; varied, staggered scroll reveals (content still visible without JavaScript); slow ambient hero motion; parallax on the hero picture; counters for supplied numbers; a header that reacts to scrolling; hover and press feedback; a sliding mobile menu; 60fps, reduced motion respected. If a reference animation exists, match its kinds, timings and easing.
> 5. **Fully responsive** at 360, 390, 768, 1024 and 1440 pixels. No sideways scroll, 44px tap targets, readable type.
> 6. **Plain, human copy.** No stock phrases, no filler words, no invented testimonials or statistics; headings name real things; buttons say what the visitor gets.
> 7. **Last, check it is theirs.** Re-read the brief. Anything left over from a template or invented is replaced or removed.

## The prompt for the missing-pages step

> The website below already exists. Write ONLY the pages that are missing. Each is a complete HTML page using EXACTLY the same head links, header with its menu and footer as index.html, and the site's existing classes and motion attributes. Content only from the client's brief. One h1, two to four sections, one clear action. New styles go in css/pages.css. Return no existing files.
