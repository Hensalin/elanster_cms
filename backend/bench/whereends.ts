/* Prints the source around the point where the parser closes a given element, to find markup that ends it early. Usage: npx tsx bench/whereends.ts <html> <class substring> */
import fs from "node:fs";
import { parseDocument, DomUtils } from "htmlparser2";
import type { Element } from "domhandler";

const [file, cls] = process.argv.slice(2);
const html = fs.readFileSync(file, "utf8");
const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
const el = DomUtils.findOne((e) => (e.attribs?.class ?? "").includes(cls), doc.children, true) as Element | null;
if (!el) throw new Error("not found");
const s = el.startIndex!, e = el.endIndex!;
console.log("start", s, "end", e, "length", e - s);
const kids = el.children.filter((c): c is Element => c.type === "tag");
for (const k of kids) console.log(" child", k.name, (k.attribs.class ?? "").slice(0, 50), k.startIndex, k.endIndex);
const last = kids[kids.length - 1];
console.log("--- around the end of the last child:\n" + html.slice(last.endIndex! - 300, last.endIndex! + 500));
