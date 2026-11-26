/* Prints the top-level structure inside #main of copied Framer pages, to compare a good copy with a broken one. Usage: npx tsx bench/mainparts.ts <html> [<html> ...] */
import fs from "node:fs";
import { parseDocument, DomUtils } from "htmlparser2";
import type { Element } from "domhandler";

for (const file of process.argv.slice(2)) {
  const html = fs.readFileSync(file, "utf8"); const doc = parseDocument(html);
  const main = DomUtils.findOne((e) => e.attribs?.id === "main", doc.children, true) as Element | null;
  console.log("==", file, html.length);
  if (!main) { console.log("  no #main"); continue; }
  const show = (e: Element, depth: number) => {
    for (const c of e.children.filter((x): x is Element => x.type === "tag")) {
      console.log("  ".repeat(depth + 1) + c.name + "." + (c.attribs.class ?? "").slice(0, 45) + " [" + (c.attribs["data-framer-name"] ?? "") + "] kids " + c.children.length + " text " + DomUtils.textContent(c).replace(/\s+/g, " ").trim().slice(0, 40));
      if (depth < 1) show(c, depth + 1);
    }
  };
  show(main, 0);
}
