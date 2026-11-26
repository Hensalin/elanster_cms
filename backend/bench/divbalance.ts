/* Finds the smallest elements whose source has more closing </div> than opening <div (a cut that removed an opening tag). Usage: npx tsx bench/divbalance.ts <html> */
import fs from "node:fs";
import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";

const html = fs.readFileSync(process.argv[2], "utf8");
const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
const bad: { name: string; cls: string; s: number; e: number; diff: number }[] = [];
const isEl = (n: AnyNode): n is Element => n.type === "tag";
const visit = (n: AnyNode) => {
  if (!isEl(n)) return;
  const src = html.slice(n.startIndex!, n.endIndex! + 1);
  const diff = (src.match(/<div\b/g) ?? []).length - (src.match(/<\/div>/g) ?? []).length;
  const kidsBad = n.children.filter(isEl).some((c) => { const s = html.slice(c.startIndex!, c.endIndex! + 1); return (s.match(/<div\b/g) ?? []).length !== (s.match(/<\/div>/g) ?? []).length; });
  if (diff !== 0 && !kidsBad && n.name !== "html" && n.name !== "body") bad.push({ name: n.name, cls: (n.attribs.class ?? "").slice(0, 40), s: n.startIndex!, e: n.endIndex!, diff });
  n.children.forEach(visit);
};
doc.children.forEach(visit);
for (const b of bad.slice(0, 8)) { console.log(b.name, b.cls, b.s, b.e, "diff", b.diff); console.log("   " + html.slice(b.s, Math.min(b.e + 1, b.s + 700)).replace(/style="[^"]*"/g, "style=…")); }
