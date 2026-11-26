/* The benchmark runner. One case = a reference plus a brief (bench/cases/<id>.json). It runs the REAL pipeline (freshBuild) and writes the site to bench/out/<id>/, then prints a score
   from the checks (files, links, phone rules, motion, brand, contacts, AI look), the final content check, and the built-page behaviour test.

   Two modes:
     npx tsx bench/run.ts flowdesk            real AI, whatever keys are in .env.local (Claude, Gemini, ...)
     npx tsx bench/run.ts flowdesk --replay   the AI's answers come from bench/replay/<id>/ (plan.json, foundation/, pages/): the pipeline is real, only the model's output is pre-written,
                                              so it needs no key and no quota. Use it to test the pipeline itself and to compare a hand-written ideal with a real model's result. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith("--")) ?? "flowdesk";
const replay = args.includes("--replay");
for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim(); }

function walk(dir: string): string[] { return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); }

function installReplay(caseId: string) {
  for (const k of ["GEMINI_API_KEY", "OPENAI_COMPAT_API_KEY", "OPENAI_COMPAT_BASE_URL", "OPENAI_COMPAT_MODEL"]) delete process.env[k];
  process.env.ANTHROPIC_API_KEY = "replay"; process.env.AI_PROVIDER = "anthropic";
  const root = join("bench", "replay", caseId); const real = globalThis.fetch;
  const block = (path: string, content: string) => `=== FILE: ${path} ===\n${content.replace(/\r\n/g, "\n").replace(/\n$/, "")}\n=== END FILE ===`;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.includes("api.anthropic.com/v1/messages")) return real(input, init);
    const body = JSON.parse(String(init?.body)) as { system?: unknown; tools?: unknown[]; messages: { content: unknown }[] };
    const sys = Array.isArray(body.system) ? (body.system as { text: string }[]).map((b) => b.text).join("\n") : String(body.system ?? "");
    const last = body.messages[body.messages.length - 1].content;
    const text = Array.isArray(last) ? (last as { type: string; text?: string }[]).filter((b) => b.type === "text").map((b) => b.text).join("\n") : String(last);
    let reply: string; let stage: string;
    if (body.tools?.length) { stage = "reviewer agent (replay: no edits)"; reply = "Replay mode: the reviewer is not run."; }
    else if (sys.includes("design director of a small studio")) { stage = "plan"; reply = readFileSync(join(root, "plan.json"), "utf8"); }
    else if (text.includes("Write the SHARED foundation")) { stage = "foundation"; reply = walk(join(root, "foundation")).map((p) => block(relative(join(root, "foundation"), p).replace(/\\/g, "/"), readFileSync(p, "utf8"))).join("\n\n"); }
    else if (text.includes("Write ONE page of the website")) { const f = /THIS PAGE: ([\w.-]+\.html)/.exec(text)?.[1] ?? "index.html"; stage = `page ${f}`; reply = block(f, readFileSync(join(root, "pages", f), "utf8")); }
    else if (text.includes("The site below was checked")) { stage = "fix pass (replay: no edits)"; reply = "No changes."; }
    else throw new Error("replay: an AI call the harness does not know:\n" + text.slice(0, 200));
    console.log(`  [replay] answered: ${stage}`);
    return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: reply }], usage: { input_tokens: 0, output_tokens: 0 } }), { status: 200 });
  }) as typeof fetch;
}

(async () => {
  if (replay) installReplay(id);
  const { findRef } = await import("../src/lib/framerrefs"); const { briefSchema } = await import("../src/lib/aibrief");
  const { freshBuild } = await import("../src/lib/freshbuild"); const { probeSite } = await import("../src/lib/sitecheck"); const { finalVerify } = await import("../src/lib/finalverify");
  const c = JSON.parse(readFileSync(join("bench", "cases", `${id}.json`), "utf8")) as { reference: string; brief: unknown };
  // a reference is a slug from the CMS list, or any public https address of a live site
  const live = /^https:\/\//i.test(c.reference) ? new URL(c.reference) : null;
  const ref = live
    ? ({ source: "other", slug: live.hostname.split(".")[0], name: live.hostname.split(".")[0].replace(/^./, (x) => x.toUpperCase()), categories: [], categoryLabels: [], tags: [], status: "", image: null, description: "", url: live.href, preview: live.href } as never as NonNullable<ReturnType<typeof findRef>>)
    : findRef(c.reference);
  if (!ref) throw new Error(`reference not found: ${c.reference}`);
  const brief = briefSchema.parse(c.brief);
  console.log(`CASE ${id} | reference ${ref.name} | mode ${replay ? "REPLAY (model output pre-written)" : "real AI"}`);
  const t0 = Date.now();
  const r = await freshBuild(ref, brief, { onStep: (s) => console.log(`- ${s}`) });
  const out = join("bench", "out", id); if (existsSync(out)) rmSync(out, { recursive: true, force: true });
  for (const f of r.files) { const p = join(out, f.path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, f.b64 ? Buffer.from(f.content, "base64") : f.content); }
  writeFileSync(join(out, "REPORT.txt"), r.report + "\n\nNOTES\n" + r.notes.map((n) => `- ${n}`).join("\n") + "\n");
  const checks = [...probeSite(r.files, brief), ...finalVerify(r.files, brief)];
  const n = (s: string) => checks.filter((x) => x.status === s).length;
  console.log(`\nDONE in ${Math.round((Date.now() - t0) / 1000)} s. Files: ${r.files.length}. Pages: ${r.plan.pages.map((p) => p.file).join(", ")}`);
  console.log(`SCORE  ok ${n("ok")} | warn ${n("warn")} | fail ${n("fail")}`);
  for (const x of checks.filter((x) => x.status !== "ok")) console.log(`  [${x.status}] ${x.id}: ${x.label}. ${x.detail}`);
  console.log("\nNOTES"); for (const x of r.notes) console.log(`- ${x}`);
  console.log(`\nSite written to backend/bench/out/${id}/ (REPORT.txt inside).`);
})().catch((e) => { console.error("FAILED:", e instanceof Error ? e.message : e); process.exit(1); });
