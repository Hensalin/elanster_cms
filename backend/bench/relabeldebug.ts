/* Reproduces the menu relabel on the plain Accrue copy and shows what a menu link looks like before and after. Usage: npx tsx bench/relabeldebug.ts */
import fs from "node:fs";
import { relabelMenu, menuOf } from "../src/lib/pagemanager";

let html = fs.readFileSync("bench/out/accrue-clone/index.html", "utf8");
html = html.replace(/href="\.?([a-z-]+)(\.html)+"/g, 'href="$1.html"');
const files = [{ path: "index.html", content: html }, { path: "pricing.html", content: "<html><body><h1>P</h1></body></html>" }, { path: "contact.html", content: "<html><body><h1>C</h1></body></html>" }];
console.log("menu:", JSON.stringify(menuOf(files)).slice(0, 400));
const bal = (s: string) => (s.match(/<div\b/g) ?? []).length - (s.match(/<\/div>/g) ?? []).length;
const out = relabelMenu(files, "pricing.html", "Prices")[0].content;
console.log("div balance before", bal(html), "after", bal(out));
console.log("links now saying Prices:", out.split(">Prices<").length - 1, "| old label left:", (out.match(/>Pricing</g) ?? []).length);
const i = out.indexOf('data-framer-name="Light" href="pricing.html"');
console.log(out.slice(i - 100, i + 600).replace(/style="[^"]*"/g, "style=…"));
