/* Runs cleanClone on a saved page and counts what is left of the template maker's marketing. Usage: npx tsx bench/cleancheck.ts <html> */
import fs from "node:fs";
import { cleanClone } from "../src/lib/cloneclean";

const html = fs.readFileSync(process.argv[2], "utf8");
const { files, report } = cleanClone([{ path: "index.html", content: html }, { path: "css/site.css", content: "" }]);
const out = files.find((f) => f.path === "index.html")!.content;
const bal = (s: string) => (s.match(/<div\b/g) ?? []).length - (s.match(/<\/div>/g) ?? []).length;
console.log(JSON.stringify({ removed: report.elements, scripts: report.scripts, getTemplate: (out.match(/Get Template/g) ?? []).length, forFramer: (out.match(/exclusively for Framer/g) ?? []).length, divBalance: bal(out) }));
