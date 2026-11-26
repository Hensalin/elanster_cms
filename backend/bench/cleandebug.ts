/* Shows what cleanClone removes from a saved page, to debug a copy that lost its layout. Usage: npx tsx bench/cleandebug.ts <html file> */
import fs from "node:fs";
import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";

const html = fs.readFileSync(process.argv[2], "utf8");
const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
const isEl = (n: AnyNode): n is Element => n.type === "tag" || n.type === "script" || n.type === "style";
const text = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && n.name !== "script" && n.name !== "style" ? n.children.map(text).join(" ") : "");
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const CREDIT = /\b(built|made|designed|created|crafted|template)\b.{0,50}\b(for|with|in|on|by)\s+(framer|webflow)\b|\bmade in (framer|webflow)\b/i;
const BUY = /^\s*(buy( this)?( template| theme| now)?|purchase( template| theme)?|get (this )?(template|theme)|remix( this)?( template)?|use (this )?template|buy on (themeforest|envato))\s*[→>»↗]?\s*$/i;
const visit = (n: AnyNode) => {
  if (!isEl(n)) return;
  const t = flat(text(n)); const p = n as unknown as { startIndex: number; endIndex: number };
  if (!/^(html|body|head|main)$/.test(n.name)) {
    if (CREDIT.test(t) && t.length < 120 && !n.children.some((c) => isEl(c) && CREDIT.test(flat(text(c))))) { console.log("CREDIT", n.name, p.startIndex, p.endIndex, JSON.stringify(t), "| raw:", html.slice(p.startIndex, Math.min(p.endIndex + 1, p.startIndex + 200))); return; }
    if ((n.name === "a" || n.name === "button") && BUY.test(t)) { console.log("BUY", n.name, p.startIndex, p.endIndex, JSON.stringify(t), "| ends with:", html.slice(Math.max(p.startIndex, p.endIndex - 40), p.endIndex + 1)); return; }
  }
  n.children.forEach(visit);
};
doc.children.forEach(visit);
