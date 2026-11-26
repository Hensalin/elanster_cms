/* Applies the Framer-to-plain-HTML step to a finished copy in bench/out/<id> and writes bench/out/<id>-static. Used to test the step without re-running the rewrite. */
import fs from "node:fs";
import path from "node:path";
import { framerStatic } from "../src/lib/framerstatic";

const id = process.argv[2]; if (!id) throw new Error("usage: tsx bench/apply-static.ts <out-folder>");
const src = path.join(__dirname, "out", id), dst = path.join(__dirname, "out", id + "-static");
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(src).map((p) => { const rel = path.relative(src, p).replace(/\\/g, "/"); const text = /\.(html?|css|js|svg|json|txt)$/i.test(p); return text ? { path: rel, content: fs.readFileSync(p, "utf8") } : { path: rel, content: fs.readFileSync(p).toString("base64"), b64: true }; });
const r = framerStatic(files);
fs.rmSync(dst, { recursive: true, force: true });
for (const f of r.files) { const p = path.join(dst, f.path); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, f.b64 ? Buffer.from(f.content, "base64") : f.content); }
console.log(JSON.stringify(r.report));
