# AI website builder in the CMS: status, gaps and the request

## 1. What it is
A client picks a reference website and fills in a form (business, facts, colour, pages, pictures, optional screenshots of their own product). The CMS builds a new website in the reference's look and movement, from the client's own content only. The result opens as a draft in the editor (click to edit, page manager, history, full check) and is published to GitHub.

## 2. How a build works, in plain steps
1. The form becomes one brief. Pictures are collected (the client's own first, then safe free photos with credits).
2. A real browser opens the reference's live page, scrolls it, takes screenshots (desktop, scrolled, phone) and measures its motion.
3. **AI call 1, plan:** pages, design direction, which motion parts to use, questions for missing facts.
4. **AI call 2, foundation:** the shared styles, script, header and footer.
5. **AI calls 3 and on, pages:** one call per page.
6. Code assembles the pages, repairs links, checks the files, and sets the brand colour and the client's contact details (the AI is not trusted with those).
7. **AI fix pass:** real check failures go back to the AI. A pass is thrown away if it removes pages, forms, links or the client's facts.
8. **AI reviewer with tools:** it takes screenshots of the finished site, compares with the reference, edits files and looks again.
9. A final check, a real browser test, and a delivery report that lists what was tested and what was not.

Our own tested motion kit (sticky step lists, tabs, filters, counters, bars, reveals) is used for the moving parts, so the AI does not have to write fragile scroll code.

## 3. What is built and verified
- The full workflow above is in the code.
- 44 automated tests pass, including tests that run a real browser: the motion kit (scrolling, clicking, keyboard), the mobile menu and keyboard checks, and screenshots of a live page.
- The checks catch: broken links and files, phone layout problems, low contrast, invented numbers or quotes, wrong contact details, forms that go nowhere, and AI-look habits (gradient text, glows, repeated card grids).
- Failure handling: a failed AI plan stops the build with the reason instead of producing a generic site. AI errors say what the provider answered.

## 4. What is NOT proven yet (important)
- **No full build has been run with a strong model since the latest changes.** The free Gemini quota is used up. Everything above was tested with a scripted AI and a real browser, not with real model output.
- The first real build (FlowDesk, a SaaS) looked plain and static. We found why: the AI plan call failed and the build silently used a generic plan, and the AI had never seen the reference. Both are fixed in code. The fix has not been confirmed on a real model.

**Evidence from a full pipeline run (no AI key needed).** A benchmark case (FlowDesk, a SaaS, in the style of the Saasbright reference) was run through the real pipeline with the model's answers written by hand (`backend/bench`, replay mode). The real parts ran: live screenshots and motion measurements of the reference, the motion kit, assembly, repairs, all checks, a real browser test and the delivery report. Result: 44 checks pass, 0 warnings, 0 failures, in about 35 seconds. In a real browser the site shows the reference's structure and movement: a product window in the first screen with switchable Timeline, Board and List screens, a sticky four-step list that follows the scroll beside four different product screens, bars that fill when seen, and a slow strip. What this proves: the pipeline works end to end. What it does not prove: that a real model writes output this good. That needs the API key.

## 5. Gaps still open
| Gap | Effect |
|---|---|
| Design in stages (shared design and home page first, screenshot, compare, fix, then other pages) | Today the site is reviewed once at the end |
| Automatic side-by-side comparison with the reference | The CMS now takes live screenshots of the reference and shows them to the AI, but nothing scores the difference |
| Product screens and dashboards (screen spec from screenshots, labelled sample data, app-screen rules, full dashboard pages) | A SaaS site cannot yet show a convincing dashboard |
| A quality benchmark | **Started:** a runner and one case (FlowDesk). More cases, and runs with a real model, are needed before it can prove a change helps |
| ~~Tests of a built site's tabs, steps and menu~~ **Done:** every page that uses the kit is used in a real browser (tabs, steps, filters, script errors) and a broken page fails |
| Chat editing in the editor and per-client style memory | The user cannot say "make the hero bigger" and have the AI edit and re-check |
| Pictures: resizing, WebP, AI-made images | Images are not optimised |
| Hosting: the browser steps need Chrome or Edge, builds run as in-memory jobs | Not ready for a serverless host without a worker |
| Licence decision on GSAP (not MIT; has terms about competing visual builders) | Needs a decision before client use |
| ~~Safety: the render route lacks an extra admin guard~~ | **Done:** super-admin only |
| Cost and time per build are unmeasured | Needed to set a budget |

## 6. Why a strong paid model is needed
- Free models are weaker at long HTML and CSS, at looking at screenshots, and at using tools. The reviewer step depends on tool calls.
- The free quota ends after about one full build, so quality cannot be tested.
- With a Claude key: the plan and shared design use the strongest model with reasoning turned on, pictures are understood better, and the reviewer works reliably. This is a setting change; no rebuild is needed.

## 7. Plan once the key is available
1. Run real builds on about five different references and briefs. Record time, tokens (the build notes already report them) and problems.
2. Fix what those builds show; add the staged design and screenshot comparison.
3. Build the benchmark so every change is scored.
4. Product screens and dashboards, then chat editing.

Success measures (to agree): share of builds that pass the checks without a fix pass; reviewer rating of similarity to the reference; time per build; cost per build against an agreed cap.

## 8. The request
An Anthropic (Claude) API key with a monthly spending cap. Estimate the cap as: builds per month × tokens per build (shown in each build's notes) × the provider's current price. Start with a small cap for the first five test builds, then raise it using the measured cost.

---

# Master prompt to audit this workflow (paste into any AI with the files attached)

Attach: `docs/boss-brief.md`, `docs/spec-coverage.md`, `docs/master-prompt.md`, `docs/separate-prompts.md`, and the source files `backend/src/lib/freshbuild.ts`, `ai.ts`, `fixloop.ts`, `agentrefine.ts`, `finalverify.ts`, `rendercheck.ts`, `motionkit.ts`, `techcatalog.ts`.

```
You are a senior reviewer of AI-powered website generators. Audit the attached workflow. Do not trust the written claims: check each against the source code.

1. For every claim in boss-brief.md sections 2, 3 and 4, find the code that implements it (file and function) and say CONFIRMED, PARTIAL or NOT FOUND, with the evidence.
2. List contradictions between the prompts (master-prompt.md, separate-prompts.md) and the code, and rules in the prompts that no code can verify.
3. Find failure modes that would make a generated site look generic, static, wrong or unsafe. For each: how it happens, how it would be noticed, how severe (high, medium, low).
4. Check the AI client for provider-fallback, retry, validation, cost and security problems (secrets, untrusted input, prompt injection from scraped pages, SSRF).
5. Check what the tests really prove and what they do not.
6. List what is missing compared with a production AI website generator: reference research, content extraction, design planning, development, testing and delivery.
7. Give a prioritised fix list (top 10) with an effort estimate (small, medium, large) and what to measure to prove each fix worked.

Rules: never invent facts, files or line numbers; say "not verifiable from the attached files" when needed; separate what you observed from what you infer; keep the answer as tables and short bullets.
```
