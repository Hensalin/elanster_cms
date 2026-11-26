/* Compares a generated site with its reference, both measured in a real browser the same way, and lists the gaps with a fix for each.
     npx tsx bench/compare.ts accrue-flowdesk            uses bench/cases/<id>.json for the reference and bench/out/<id>/ for the site
   Writes bench/out/<id>/GAPS.md as well. */
import { readFileSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { readdirSync, statSync } from "node:fs";

function walk(dir: string): string[] { return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); }

(async () => {
  const id = process.argv[2] ?? "accrue-flowdesk";
  const c = JSON.parse(readFileSync(join("bench", "cases", `${id}.json`), "utf8")) as { reference: string };
  const { scanReference } = await import("../src/lib/refscan"); const { withServedSite } = await import("../src/lib/rendercheck"); const { compareScans, gapText } = await import("../src/lib/refcompare");
  const root = join("bench", "out", id);
  const files = walk(root).filter((p) => !/REPORT\.txt$|GAPS\.md$/.test(p)).map((p) => { const bin = [".png", ".jpg", ".jpeg", ".webp"].includes(extname(p)); const b = readFileSync(p); return { path: p.slice(root.length + 1).replace(/\\/g, "/"), content: bin ? b.toString("base64") : b.toString("utf8"), ...(bin ? { b64: true } : {}) }; });
  console.log(`Measuring the reference ${c.reference} ...`);
  const ref = await scanReference(c.reference, { maxShots: 3, stops: 7 });
  console.log("Measuring the generated site ...");
  const mine = await withServedSite(files, (base, home) => scanReference(`${base}/${home}`, { allowLocal: true, maxShots: 3, stops: 7 }));
  if (!ref.scan || !mine.scan) throw new Error(`could not measure: ${ref.error ?? ""} ${mine.error ?? ""}`);
  const gaps = compareScans(ref.scan, mine.scan, ref.motionRows, mine.motionRows);
  const table = [["", "reference", "this site"], ["sections", ref.scan.blocks.length, mine.scan.blocks.length], ["dark sections", ref.scan.blocks.filter((b) => b.dark).length, mine.scan.blocks.filter((b) => b.dark).length], ["page height (px)", ref.scan.height, mine.scan.height], ["canvases", ref.scan.canvases.length, mine.scan.canvases.length], ["script-animated elements", ref.scan.styled, mine.scan.styled], ["CSS animations", ref.scan.anim, mine.scan.anim], ["CSS transitions", ref.scan.trans, mine.scan.trans], ["sticky parts", ref.scan.sticky, mine.scan.sticky], ["pictures", ref.scan.pictures, mine.scan.pictures], ["heading", `${ref.scan.h1?.family} ${ref.scan.h1?.size}`, `${mine.scan.h1?.family} ${mine.scan.h1?.size}`]];
  const md = `# Gaps: ${id} against ${c.reference}\n\n| | reference | this site |\n|---|---|---|\n${table.slice(1).map((r) => `| ${r.join(" | ")} |`).join("\n")}\n\n## Gaps, most serious first\n${gapText(gaps)}\n`;
  writeFileSync(join(root, "GAPS.md"), md); console.log("\n" + md);
})().catch((e) => { console.error("FAILED:", e instanceof Error ? e.message : e); process.exit(1); });
