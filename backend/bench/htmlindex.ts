/* Turns a homepage HTML file into a product index draft and prints the theme the CMS read. Usage: npx tsx bench/htmlindex.ts <page.html> [out.md] */
import { readFileSync, writeFileSync } from "node:fs";
import { indexDraftFromHtml, parseProductIndex } from "../src/lib/productindex";
import { themeRules } from "../src/lib/clienttheme";
const html = readFileSync(process.argv[2], "utf8");
const d = indexDraftFromHtml(html, process.argv[2].split(/[\/]/).pop());
if (process.argv[3]) writeFileSync(process.argv[3], d.text);
const r = parseProductIndex(d.text);
console.log(r.understood, r.missing.length, d.notes);
console.log(themeRules(r.index.theme));
