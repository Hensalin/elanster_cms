# Plan: test on the free key now, switch to Claude later

The code is the same either way. Only the settings in `backend/.env.local` change.

## Now (testing, free key)
- `GEMINI_API_KEY` set. Every stage works on it. Limits: a small daily quota, a weaker model, and no tool-call guarantee for the reviewer.
- Run one fresh build and read the notes: "AI usage", "Questions for the client", "Final check", "Refinement agent".
- Upload screenshots in the form (the new "Screenshots to look at" box). They go to the plan and foundation calls and to the reviewer.

## When the Claude key arrives (settings only)
1. `ANTHROPIC_API_KEY=...` (Claude is tried first; Gemini stays as the fallback).
2. `ANTHROPIC_STRONG_MODEL=claude-opus-5-5` for the plan and the shared design. `ANTHROPIC_MODEL` stays the main model for the pages.
3. Thinking is already on for those two stages (`AI_THINKING=0` turns it off).
4. Run the same build again and compare with the free-key result.

## Built in this step
- Several screenshots (up to 5, plus the cover) are sent with the plan and foundation calls, labelled as pictures to look at, never as site pictures or business facts.
- A "strong" model setting and Claude thinking for the plan and the foundation.
- The reviewer agent can look at the same screenshots.
- Final content and function check; fixer and reviewer cannot remove pages, forms, links or client facts.
- AI errors are classified; empty replies are caught; cache use is measured, not assumed.

## Next: product screens (a dashboard)
1. **Plan:** the plan marks which pages are app screens, and the contract carries a `screens` section (layout shell, menu, cards, charts, tables, filters, states), each line OBSERVED or INFERRED.
2. **Demo data:** one `js/demo-data.js` file, labelled "Demo data" on screen; the no-invented-numbers rule allows this and nothing else.
3. **Library:** add a chart library (pinned, local) to the catalogue.
4. **Page prompt:** an app-screen layer: shell with sidebar and top bar, stat cards, charts, sortable and filterable tables, empty, loading and error states, keyboard use.
5. **Checks:** app actions are not "dead buttons"; the report lists sign-in, real data and payments as not configured.

## Still open after that
Comparing the finished site with the reference screenshot by screenshot, resizing and converting pictures, Lighthouse, crawling the reference's inner pages, searching GitHub per site.
