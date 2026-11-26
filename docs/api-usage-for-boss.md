# How the CMS uses the AI API (for approval of a Claude API key)

## What the AI does, and what it does not
The AI writes: the website plan, the shared design (styles, header, footer), each page, fixes for problems the checks find, and a reviewer pass that looks at screenshots and edits files.
Plain code does everything that must be reliable: reading the reference in a real browser, assembling pages, repairing links, setting the client's brand colour and contact details, all checks, and all browser tests. The AI is never trusted with those.

## What a build sends to the API
- One call to plan, one call for the shared design, one call per page, up to two fix calls, and a reviewer that may take up to 14 steps with tools.
- Each call carries the same long design instructions (about 45,000 characters, roughly 11,000 tokens), the client's brief, the plan, and for the plan call pictures: screenshots of the live reference and any screenshots the client uploaded.
- Only the client's own brief and pictures and screenshots of a public reference are sent. No passwords or keys are ever put into a prompt or a generated site.

## One real measurement
A six-page build (the first FlowDesk test) used about 176,000 input tokens (74,000 of them read from the provider's cache) and 36,000 output tokens for the plan, shared design and pages. The fix and reviewer steps add more. Every build now reports its own token use in its notes, so the cost per build is measured, not guessed.

## Settings (server side only, in the backend settings file; the key never reaches a browser)
- `ANTHROPIC_API_KEY`: the Claude key. It is tried first.
- `ANTHROPIC_STRONG_MODEL`: the strongest model, used for the plan and the shared design, with reasoning turned on.
- `ANTHROPIC_MODEL`: the model for the pages and fixes.
- Fallbacks if Claude is busy or out of quota: Gemini, or any OpenAI-style provider. Temporary errors are retried; a refused request stops with the provider's own message.
- Free keys do not work for real builds: the Gemini free quota ran out after one full build, and a free Groq key rejected the prompt as too large.

## What is proven and what is not
- Proven without a key: the full pipeline runs end to end (one test site built through it with hand-written model output scored 44 checks passed, 0 failed), the motion and product-screen building blocks work in a real browser, and 49+ automated tests pass.
- Not proven: how well a real model writes the plan, design and pages. That needs the key. The first five real builds on different references will show it, and each build reports its time and token use.

## The request
An Anthropic (Claude) API key with a monthly spending cap. Estimate the cap as: builds per month x tokens per build (from the build notes) x the provider's current price. Start with a small cap for five test builds, then set the real cap from the measured cost.
