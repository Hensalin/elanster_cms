/* Lists the church-only lines in the shared writing rules the copy step sends to the AI. Usage: npx tsx bench/churchwords.ts */
import { COPY, PAIN_POINTS, ANTI_SLOP, SEO_PERF, TYPOGRAPHY } from "../src/lib/skills";
const all: Record<string, string> = { COPY, PAIN_POINTS, ANTI_SLOP, SEO_PERF, TYPOGRAPHY };
for (const [k, v] of Object.entries(all)) {
  const hits = v.split("\n").filter((l) => /church|worship|sermon|service time|pastor|congregation|ministr|prayer|parish|denomination|sunday|faith|visitor/i.test(l));
  console.log("==", k, hits.length);
  for (const h of hits) console.log("   " + h.slice(0, 260));
}
