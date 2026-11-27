/* Prints the blueprint of live pages. Usage: npx tsx bench/blueprint.ts <url> [url...] */
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openBrowser } from "../src/lib/rendercheck";
import { readBlueprint } from "../src/lib/refblueprint";

(async () => {
  const b = await openBrowser(mkdtempSync(join(tmpdir(), "bp-")), true); if (!b) throw new Error("no browser");
  try { for (const url of process.argv.slice(2)) { const t = Date.now(); const r = await readBlueprint(b, url); console.log(`${r.text}\n(${Date.now() - t} ms)\n`); } }
  finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
