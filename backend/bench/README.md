# Benchmark

One case is a reference and a brief (`cases/<id>.json`). The runner builds a site with the real pipeline and scores it with the file checks, the final content check and the built-page behaviour test.

```
npx tsx bench/run.ts flowdesk            # real AI: whatever keys are in .env.local (Claude, Gemini, ...)
npx tsx bench/run.ts flowdesk --replay   # the model's answers come from bench/replay/flowdesk/ (no key, no quota)
```

- **Replay mode** keeps everything real (the live reference screenshots, the motion kit, assembly, repairs, checks, browser tests, report) and replaces only the model's output with hand-written files. It proves the pipeline works and gives an "ideal" to compare a real model against.
- **Real mode** is the number that matters: run it with each AI you consider and compare the SCORE line and the screenshots.
- The site is written to `bench/out/<id>/` (not committed). Look at it with a static server and compare with the reference.

Add a case by writing `cases/<id>.json` (a reference slug and a brief). For replay, add `replay/<id>/plan.json`, `foundation/` (css/style.css, js/main.js, _head.html, _header.html, _footer.html, favicon.svg) and `pages/<file>.html`.
