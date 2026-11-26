# Plan: SaaS websites with a moving product dashboard inside them

## What the two examples do (observed from your screenshots and the live site)
**Saasbright / "Ondrel" (Framer template)**
- The hero is a large product window on a soft gradient: window bar, app sidebar, a timeline with a blue "Today" line, progress bars, and a floating card ("Weekly update, drafted").
- Further down, a sticky list of four steps on the left (Collect requests, Plan the roadmap, Track the work, Ship and share). A different product screen sits on the right for each step: a requests table with filter chips, vote counts, tags and status dots.
- Headings are two-tone: dark for the claim, grey for the rest.

**Daily Devotionals (dailydevotional-23571.web.app)**
- The hero holds a phone with a live-looking dashboard (total published, upcoming schedule, status tags).
- A scrolling strip of languages, feature cards that change the phone screen, a three-step section, a calendar with a status legend, and a roles section.

**What they share:** the product is shown as real interface in context, built from page elements (not flat pictures), and it changes as you scroll or click.

## What the generator needs (building blocks)
1. **Mockup kit** (CSS and a little JavaScript, in the shared foundation): window frame, phone frame, sidebar, tabs, table rows with chips and status dots, timeline bars with a "Today" line, stat cards, small SVG charts, a floating card.
2. **Choreography:** sticky step list that follows the scroll; panels that switch with the step or the tab; bars that fill once in view; counters; filter chips that really filter the sample rows. Everything stays readable without JavaScript (panels stack) and respects reduced motion.
3. **Your content in the mockups:** the labels, columns, step names and features come from your product description and your screenshots, not from the reference. Sample numbers live in one `js/demo-data.js` and a small "Sample data" label is shown. This is the only place invented numbers are allowed.
4. **Your screens as input:** a picture-reading call turns your dashboard screenshots into a screen spec (layout, menu, cards, chart and table types, colours), each line observed or inferred. The mockups copy your real layout.
5. **Plan and prompts:** the plan returns `showcase` sections, each with a mockup spec; page prompts use the kit's classes; the app-screen rules (empty, loading and error states, keyboard use) are added.
6. **Checks:** a browser test that tabs and steps really switch; the sample-data label is present; no dead controls; no outside images.
7. **Later:** full dashboard pages as a front-end prototype on the same kit, with sign-in, real data and payments listed as not configured.

## Order of work
1. Mockup kit and the showcase prompt (the biggest visible change).
2. Reading the screenshots into a screen spec.
3. Demo-data file, the sample-data rule and its label.
4. Browser checks for tabs and steps.
5. Full dashboard prototype pages.

## What I need from you
SaaS name and what it does; the 4 main steps or features to show; 2 to 5 screenshots of your own dashboard; brand colour; pages wanted; the reference to follow (Saasbright is open now).

## What stays out of reach for a static site
Real sign-in, real data, payments and a database. The generated dashboard is a front end on sample data, and the report says so.

## Status
**Step 1 done (motion kit and libraries).**
- Our own kit (`backend/src/lib/motionkit.ts`): reveal, stepper (sticky scroll-linked steps), tabs, filter chips, counters, bars, marquee, parallax, header; plus plain-CSS product blocks (.ui-window, .ui-phone, .ui-app, .ui-row, .ui-chip, .ui-kpi, .ui-float). Every module is tested in a real browser session (scrolling, clicking, keys).
- Open-source libraries added to the catalogue after checking licence, upkeep and unsafe code: Chart.js 4.4.4 (MIT, for dashboard charts) and Splitting 1.0.6 (MIT, word and line reveals). Lottie was rejected because it uses `new Function`, which the CMS forbids. ScrollReveal was not considered: it is GPL.
- GSAP is not MIT. It uses GreenSock's own "no charge" licence; read gsap.com/standard-license before using it for a client, since it has terms about products that compete with visual website builders.
- The plan picks kit modules in a new `motion` field; the foundation and every page prompt receive the kit's usage notes; the delivery report lists libraries with their licences.

**Still to do:** reading dashboard screenshots into a screen spec (step 2), the demo-data file and its rule (step 3), browser checks that a built site's tabs and steps really switch (step 4), full dashboard prototype pages (step 5).
