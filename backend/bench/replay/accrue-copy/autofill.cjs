/* Queue-mode helper for the Accrue copy test: answers a text-rewrite request from the saved FlowDesk answers (batch1-4.json, plus extra.json),
   and prints the items that have no saved answer yet. Usage: node bench/replay/accrue-copy/autofill.cjs <request-id> [--write] */
const fs = require("fs"), path = require("path");
const id = process.argv[2]; const write = process.argv.includes("--write");
const q = path.join(__dirname, "..", "..", "..", ".ai-queue");
const req = JSON.parse(fs.readFileSync(path.join(q, `${id}.request.json`), "utf8"));
const msg = (req.messages || []).map((m) => (typeof m.content === "string" ? m.content : (m.content || []).map((c) => c.text || "").join(""))).join("\n");
const saved = {};
for (const f of ["batch1.json", "batch2.json", "batch3.json", "batch4.json", "extra.json"]) { const p = path.join(__dirname, f); if (fs.existsSync(p)) Object.assign(saved, JSON.parse(fs.readFileSync(p, "utf8"))); }
const items = msg.split("\n").filter((l) => l.startsWith("{\"k\"")).map((l) => JSON.parse(l));
const out = {}; const missing = [];
for (const it of items) { if (saved[it.k] !== undefined) out[it.k] = saved[it.k]; else missing.push(it); }
console.log(`items ${items.length}, saved ${Object.keys(out).length}, missing ${missing.length}`);
for (const m of missing) console.log(JSON.stringify(m));
if (write) { fs.writeFileSync(path.join(__dirname, `auto-${id}.json`), JSON.stringify(out, null, 1)); console.log("written"); }
