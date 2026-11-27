/* Makes a bench case from a client's homepage HTML: their theme and words as a product index, with a reference to follow.
   Usage: npx tsx bench/makecase.ts <page.html> <reference url> <case id> */
import { readFileSync, writeFileSync } from "node:fs";
import { indexDraftFromHtml, indexFormFill, parseProductIndex } from "../src/lib/productindex";

const [page = "bench/cases/datavicloud-home.html", reference = "https://accrue.framer.ai/", id = "accrue-datavicloud"] = process.argv.slice(2);
const { text } = indexDraftFromHtml(readFileSync(page, "utf8"), page.split(/[\\/]/).pop());
const fill = indexFormFill(parseProductIndex(text).index) as Record<string, string | string[]>;
const brief = { name: fill.name, kind: fill.purpose || "B2B platform", about: fill.about, audience: fill.audience || "", goals: (fill.goals as string[]) ?? [], tone: (fill.tone as string) || "Professional", color: fill.color || "#2563eb", mode: "Light", pages: ["Home"], language: "English", fidelity: "close", imageStyle: "reference" };
const refName = new URL(reference).hostname.split(".")[0].replace(/^./, (x) => x.toUpperCase());
writeFileSync(`bench/cases/${id}.json`, JSON.stringify({ id, reference, refName, about: `${refName} layout with the client's theme and content read from ${page}.`, brief, existing: text }, null, 2));
console.log(`bench/cases/${id}.json`, text.length, "characters of index");
