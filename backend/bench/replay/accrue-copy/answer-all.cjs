/* Answers every pending queue request of the Accrue copy test from the saved FlowDesk answers, by request kind:
   page plan -> plan.json, text batches -> saved texts (batch1-4 + extra), picture descriptions -> batch5b.json, repeated sentences -> batch6.json.
   Prints anything it cannot answer. Usage: node bench/replay/accrue-copy/answer-all.cjs */
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const here = __dirname, root = path.join(here, "..", "..", ".."), q = path.join(root, ".ai-queue");
if (!fs.existsSync(q)) { console.log("no queue"); process.exit(0); }
const pending = fs.readdirSync(q).filter((f) => f.endsWith(".request.json")).map((f) => f.replace(".request.json", "")).filter((id) => !fs.existsSync(path.join(q, `${id}.response.txt`)));
for (const id of pending) {
  const req = JSON.parse(fs.readFileSync(path.join(q, `${id}.request.json`), "utf8"));
  const msg = (req.messages || []).map((m) => (typeof m.content === "string" ? m.content : (m.content || []).map((c) => c.text || "").join(""))).join("\n");
  let file = null;
  if (/WANTED PAGES/.test(msg)) file = path.join(here, "plan.json");
  else if (/TEXTS TO (REWRITE|CHECK)/.test(msg)) {
    const out = execFileSync("node", [path.join(here, "autofill.cjs"), id, "--write"], { cwd: root }).toString();
    if (!/missing 0/.test(out)) { console.log(id, "texts not saved yet:\n" + out); continue; }
    file = path.join(here, `auto-${id}.json`);
  } else if (/TEXTS \(id, kind, text\)/.test(msg)) file = path.join(here, "batch5b.json");
  else if (/ITEMS \(id, page, heading/.test(msg)) file = path.join(here, "batch6.json");
  if (!file) { console.log(id, "unknown request kind"); continue; }
  console.log(execFileSync("node", [path.join(root, "scripts", "ai-queue.cjs"), "answer", id, file], { cwd: root }).toString().trim());
}
