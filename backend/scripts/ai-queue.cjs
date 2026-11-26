/* eslint-disable @typescript-eslint/no-require-imports */
// Helper for the AI queue (AI_PROVIDER=queue): the CMS writes each AI request into backend/.ai-queue and waits for an answer file.
//   node scripts/ai-queue.cjs list                  pending requests
//   node scripts/ai-queue.cjs show <id> [maxChars]  the request: stage, pictures, and the message
//   node scripts/ai-queue.cjs answer <id> <file>    write the answer for a request from a file
//   node scripts/ai-queue.cjs wait [seconds]        wait until a request exists, print it, exit (for a background watcher)
const fs = require("fs"), path = require("path");
const dir = process.env.AI_QUEUE_DIR || path.join(process.cwd(), ".ai-queue");
const pending = () => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".request.json")).sort() : []);
const load = (id) => JSON.parse(fs.readFileSync(path.join(dir, `${id}.request.json`), "utf8"));
const line = (id) => { const r = load(id); const chars = r.messages.reduce((n, m) => n + m.content.length, 0); return `${id} | ${r.stage} | tier ${r.tier}${r.think ? " +thinking" : ""} | message ${chars} chars | ${r.messages.reduce((n, m) => n + m.images.length, 0)} picture(s) | max ${r.maxTokens} tokens`; };
const [cmd, a, b] = process.argv.slice(2);
if (cmd === "list") { const p = pending(); console.log(p.length ? p.map((n) => line(n.replace(".request.json", ""))).join("\n") : "(no pending requests)"); }
else if (cmd === "show") {
  const r = load(a); const max = Number(b) || 60000;
  console.log(`REQUEST ${r.id} | stage: ${r.stage} | tier: ${r.tier} | system prompt: ${path.join(dir, r.systemFile)}`);
  r.messages.forEach((m) => { m.images.forEach((i) => console.log(`PICTURE: ${path.join(dir, i)}`)); console.log(`--- ${m.role} message ---`); console.log(m.content.length > max ? m.content.slice(0, max) + `\n[cut: ${m.content.length - max} more characters]` : m.content); });
}
else if (cmd === "answer") { const text = fs.readFileSync(b, "utf8"); fs.writeFileSync(path.join(dir, `${a}.response.txt`), text); console.log(`answered ${a} (${text.length} chars)`); }
else if (cmd === "wait") {
  const until = Date.now() + (Number(a) || 3600) * 1000;
  (function tick() { const p = pending(); if (p.length) { console.log(p.map((n) => line(n.replace(".request.json", ""))).join("\n")); return; } if (Date.now() > until) { console.log("(no request arrived)"); return; } setTimeout(tick, 1500); })();
}
else console.log("usage: list | show <id> [maxChars] | answer <id> <file> | wait [seconds]");
