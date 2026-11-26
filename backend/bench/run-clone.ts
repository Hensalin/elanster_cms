/* The COPY-then-EDIT path, end to end, outside the web screen: copy a reference's public demo, clean it, repair it, then make it the client's own (pages, text, colour, pictures, contacts).
     AI_PROVIDER=queue npx tsx bench/run-clone.ts accrue-flowdesk        an assistant answers the AI steps (see docs/queue-mode.md)
     npx tsx bench/run-clone.ts accrue-flowdesk                            the AI from .env.local
   The site is written to bench/out/<id>-copy/. Use only templates you have the right to reuse. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const id = process.argv[2] ?? "accrue-flowdesk";
for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim(); }

(async () => {
  const { briefSchema } = await import("../src/lib/aibrief"); const { cloneDemo } = await import("../src/lib/refclone"); const { cleanClone, staticNotes } = await import("../src/lib/cloneclean");
  const { repairFiles } = await import("../src/lib/clonerepair"); const { rewriteClone } = await import("../src/lib/clonerewrite"); const { probeSite } = await import("../src/lib/sitecheck"); const { finalVerify } = await import("../src/lib/finalverify");
  const c = JSON.parse(readFileSync(join("bench", "cases", `${id}.json`), "utf8")) as { reference: string; brief: unknown };
  const brief = briefSchema.parse(c.brief); const live = new URL(c.reference);
  const ref = { source: "other", slug: live.hostname.split(".")[0], name: live.hostname.split(".")[0].replace(/^./, (x) => x.toUpperCase()), categories: [], categoryLabels: [], tags: [], status: "", image: null, description: "", url: live.href, preview: live.href } as never as Parameters<typeof cloneDemo>[0];
  const t0 = Date.now(); const step = (s: string) => console.log(`- [${Math.round((Date.now() - t0) / 1000)} s] ${s}`);
  step("Copying the website");
  const cloned = await cloneDemo(ref); step(`copied: ${cloned.files.length} files, ${cloned.pages} pages`);
  const cleaned = cleanClone(cloned.files); let files = cleaned.files;
  step("Repairing missing files"); files = (await repairFiles(files, live.href)).files;
  const r = await rewriteClone(files, brief, { color: brief.color, refName: ref.name, onStep: step }); files = r.files; r.report.notes.unshift(...staticNotes(cleaned.report, files));
  const out = join("bench", "out", `${id}-copy`); rmSync(out, { recursive: true, force: true });
  for (const f of files) { const p = join(out, f.path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, f.b64 ? Buffer.from(f.content, "base64") : f.content); }
  const checks = [...probeSite(files, brief), ...finalVerify(files, brief)]; const n = (s: string) => checks.filter((x) => x.status === s).length;
  console.log(`\nDONE in ${Math.round((Date.now() - t0) / 1000)} s. Files: ${files.length}. texts ${r.report.texts}, changed ${r.report.changedTexts}, batches ${r.report.batches}, pictures ${r.report.pictures}`);
  console.log(`SCORE  ok ${n("ok")} | warn ${n("warn")} | fail ${n("fail")}`);
  for (const x of checks.filter((x) => x.status !== "ok")) console.log(`  [${x.status}] ${x.id}: ${x.label}. ${x.detail}`);
  console.log("\nNOTES"); for (const x of r.report.notes) console.log(`- ${x}`);
  console.log(`\nSite written to backend/bench/out/${id}-copy/`);
})().catch((e) => { console.error("FAILED:", e instanceof Error ? e.stack ?? e.message : e); process.exit(1); });
