/* Short real-browser check of "Build like Claude" in queue mode: the live reference is opened and the agent's answers come from .ai-queue (answer them with
   scripts/ai-queue.cjs). Usage: AI_PROVIDER=queue CLAUDE_MODE_STEPS=4 npx tsx bench/claude-smoke.ts */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

for (const line of (() => { try { return readFileSync(".env.local", "utf8").split(/\r?\n/); } catch { return []; } })()) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }

(async () => {
  const { briefSchema } = await import("../src/lib/aibrief"); const { claudeBuild } = await import("../src/lib/claudebuild");
  const casePath = process.env.CASE || "bench/cases/accrue-flowdesk.json"; const c = JSON.parse(readFileSync(casePath, "utf8"));
  const brief = briefSchema.parse(c.brief);
  const refName = String(c.refName || new URL(String(c.reference)).hostname.split(".")[0].replace(/^./, (x: string) => x.toUpperCase())); const ref = { source: "framer", slug: refName.toLowerCase(), name: refName, creator: null, categories: [], categoryLabels: [], url: String(c.reference), preview: String(c.reference), description: "", tags: [], status: "", image: null };
  const t0 = Date.now();
  const r = await claudeBuild(ref as never, brief, { existing: c.existing ? String(c.existing) : undefined, onStep: (s) => console.log(`[${Math.round((Date.now() - t0) / 1000)} s] ${s}`) });
  const out = join("bench", "out", String(c.id || "claude-smoke"));
  for (const f of r.files) { const p = join(out, f.path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, f.b64 ? Buffer.from(f.content, "base64") : f.content); }
  console.log(`DONE ${r.steps} steps, ${r.stopped}\n${r.notes.join("\n")}\nSUMMARY: ${r.summary}`);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
