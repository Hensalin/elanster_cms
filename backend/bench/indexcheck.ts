/* Prints what the CMS understands from a product index file. Usage: npx tsx bench/indexcheck.ts <file.md> */
import { readFileSync } from "node:fs";
import { indexFactsOnly, indexFormFill, parseProductIndex } from "../src/lib/productindex";

const t = readFileSync(process.argv[2] ?? "../docs/product-index-example-daily-devotionals.md", "utf8");
const r = parseProductIndex(t);
console.log({ understood: r.understood, missing: r.missing, warnings: r.warnings });
const ix = r.index;
console.log({ steps: ix.steps, roles: ix.roles.map((x) => [x.name, x.can.length, x.cannot.length]), trust: ix.trust, screens: ix.screens.map((x) => x.name), faq: ix.faq.length, pains: ix.pains, extra: Object.keys(ix.extra), sample: ix.sample, brand: ix.brand });
console.log(indexFormFill(ix));
console.log("facts only drops the sample section:", !indexFactsOnly(t).includes("SAMPLE DATA"), "keeps the FAQ:", indexFactsOnly(t).includes("Who can sign in"));
