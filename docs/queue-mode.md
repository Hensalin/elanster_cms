# Queue mode: an assistant answers the CMS's AI requests (no API key needed)

With `AI_PROVIDER=queue` the CMS does not call a model. Each AI request (plan, shared design, each page, a fix pass) is written as files into `backend/.ai-queue/` and the CMS waits. A person, or an assistant working in the project (Claude Code), reads the request and writes the answer. The CMS then carries on exactly as it does with a real API: assembly, repairs, checks, browser tests, report, saving the draft. Use it to check the whole workflow before a key exists.

## Turn it on
1. In `backend/.env.local` add the line `AI_PROVIDER=queue` (nothing else changes; other keys are ignored while it is set, so nothing is spent by accident).
2. Restart the backend so it reads the setting.
3. Use the CMS as normal: pick a reference, fill the form, click Generate. The progress text will stay on the AI step while the request waits.

## What the request files hold
- `<id>.request.json`: the stage (plan, foundation, page <file>, fix pass), the model tier, whether thinking was asked for, the messages, and the names of the picture files.
- `<id>.img0.jpg ...`: the pictures sent with the request (the live reference screenshots, the client's uploaded screenshots), so they can be looked at.
- `system-<hash>.txt`: the long design instructions, written once.
- The answer goes in `<id>.response.txt`: the exact text a model would return (a JSON plan, or `=== FILE: path ===` blocks).

## Helper
```
cd backend
node scripts/ai-queue.cjs list
node scripts/ai-queue.cjs show <id>
node scripts/ai-queue.cjs answer <id> <file>
node scripts/ai-queue.cjs wait
```

## Limits
- It is slow and manual: one build is several requests.
- The reviewer agent needs a real tool-calling API, so it is skipped in queue mode.
- The wait ends after 45 minutes (`AI_QUEUE_TIMEOUT_MIN`) and the build stops with a clear message.
- Quality is the quality of whoever answers. It tests the workflow, not a real model's output.
