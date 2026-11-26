/* eslint-disable @typescript-eslint/no-require-imports */
// Builds an answer file made of === FILE: path === blocks from a folder: node scripts/compose-answer.cjs <folder> <out file>
const fs = require("fs"), path = require("path");
const [dir, out] = process.argv.slice(2);
const walk = (d) => fs.readdirSync(d).flatMap((n) => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
const text = walk(dir).map((p) => `=== FILE: ${path.relative(dir, p).replace(/\\/g, "/")} ===\n${fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "")}\n=== END FILE ===`).join("\n\n");
fs.writeFileSync(out, text); console.log(`composed ${out} (${text.length} chars)`);
