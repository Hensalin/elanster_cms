import { test } from "node:test";
import assert from "node:assert/strict";
import { compareScans, gapChecks, gapText } from "../src/lib/refcompare";
import type { Scan } from "../src/lib/refscan";
import { KIT, buildKit, pickKit, pruneKit } from "../src/lib/motionkit";
import { evalInSite } from "../src/lib/rendercheck";
import { fixLoop } from "../src/lib/fixloop";

const block = (dark = false) => ({ y: 0, h: 900, bg: dark ? "#0e0b0a" : "#fff", dark, headings: 1, buttons: 1, images: 0, svgs: 0, canvases: 0, videos: 0, cols: 1, sticky: 0 });
const scan = (o: Partial<Scan> = {}): Scan => ({ styled: 0, anim: 0, trans: 0, pictures: 0, videos: 0, families: [], blocks: [], canvases: [], height: 5000, sticky: 0, fixed: 0, ...o });

test("the comparison lists what the reference has and this site lacks, most serious first", () => {
  const ref = scan({ blocks: Array.from({ length: 10 }, (_, i) => block(i === 2 || i === 6)), height: 12835, canvases: Array.from({ length: 16 }, () => ({ y: 0, w: 300, h: 300 })), styled: 1426, sticky: 1, pictures: 96, families: [{ family: "Geist Mono", count: 26, upper: 26, size: "14px", weight: "400", tracking: "normal" }, { family: "Inter", count: 20, upper: 0, size: "16px", weight: "400", tracking: "normal" }], h1: { size: "56px", weight: "400", tracking: "-1px", family: "Helvetica Neue" } });
  const mine = scan({ blocks: [block(), block(), block(), block()], height: 5767, canvases: [], styled: 0, sticky: 0, pictures: 0, families: [{ family: "Inter", count: 30, upper: 0, size: "17px", weight: "400", tracking: "normal" }], h1: { size: "56px", weight: "400", tracking: "-1.7px", family: "Inter" } });
  const gaps = compareScans(ref, mine, [{ pct: 14, moving: 20, canvases: 1, running: 3 }, { pct: 29, moving: 25, canvases: 1, running: 3 }], [{ pct: 14, moving: 2, canvases: 0, running: 1 }]);
  const ids = gaps.map((g) => g.id);
  for (const id of ["sections", "dark-bands", "height", "label-font", "canvases", "script-animation", "scroll-motion", "sticky", "pictures"]) assert.ok(ids.includes(id), `${id} is reported`);
  assert.equal(gaps[0].severity, "high"); assert.ok(gaps.every((g, i) => i === 0 || ["high", "medium", "low"].indexOf(g.severity) >= ["high", "medium", "low"].indexOf(gaps[i - 1].severity)), "sorted by severity");
  assert.match(gapText(gaps), /Reference: 10 sections\. This site: 4 sections\./);
  const checks = gapChecks(gaps);
  assert.ok(checks.every((c) => c.id.startsWith("compare-") && c.status === "warn") && !checks.some((c) => c.id === "compare-pictures"), "low gaps are not sent to the fix step");
  assert.match(checks.find((c) => c.id === "compare-sections")!.detail, /client's own content/);
});

test("a site that matches the reference has no gaps", () => {
  const s = scan({ blocks: Array.from({ length: 6 }, () => block()), canvases: [{ y: 0, w: 300, h: 300 }], styled: 300, families: [{ family: "Inter", count: 20, upper: 0, size: "16px", weight: "400", tracking: "normal" }] });
  assert.deepEqual(compareScans(s, s), []);
});

test("stagger: every child of a container enters in turn, and choosing it brings reveal along", async (t) => {
  assert.deepEqual(pickKit(["stagger"]).map((m) => m.id), ["stagger", "reveal"]);
  const k = buildKit(KIT);
  assert.ok(k.files[0].content.indexOf("stagger()") < k.files[0].content.indexOf("reveal()"), "stagger runs before reveal");
  const page = (body: string) => ({ path: "index.html", content: `<!doctype html><html><head><link rel="stylesheet" href="css/kit.css"></head><body>${body}<script src="js/kit.js"></script></body></html>` });
  // a page that only uses stagger keeps reveal when pruned
  const pr = pruneKit([page(`<ul data-stagger="rise"><li>a</li></ul>`), ...k.files]);
  assert.ok(pr.files.find((f) => f.path === "js/kit.js")!.content.includes("function reveal(") && pr.files.find((f) => f.path === "js/kit.js")!.content.includes("function stagger("));
  const html = page(`<div style="height:1400px">gap</div><ul id="l" data-stagger="rise" data-stagger-step="100"><li>a</li><li>b</li><li data-reveal="fade">c</li><li>d</li></ul><div style="height:900px">end</div>`);
  const r = await evalInSite([html, ...k.files], `(async function(){var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})},li=[].slice.call(document.querySelectorAll('#l li')),out={};out.attrs=li.map(function(e){return (e.getAttribute('data-reveal')||'')+'@'+(e.getAttribute('data-delay')||'')});out.early=li.filter(function(e){return e.classList.contains('is-in')}).length;document.getElementById('l').scrollIntoView({block:'center'});await sleep(1500);out.late=li.filter(function(e){return e.classList.contains('is-in')}).length;return out;})()`, { width: 1000, height: 700 });
  if (!r.available) return t.skip("no Chrome or Edge on this machine");
  const o = r.value as { attrs: string[]; early: number; late: number };
  assert.deepEqual(o.attrs, ["rise@0", "rise@100", "fade@", "rise@300"], "children get the kind and a growing delay; one that already has its own is left alone");
  assert.equal(o.early, 0); assert.equal(o.late, 4, "all four entered after being scrolled to");
});

test("the fix step is told the measured gaps and may keep a pass that closes them without lowering the checks", async () => {
  process.env.ANTHROPIC_API_KEY = "t"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY; delete process.env.AI_PROVIDER;
  const css = "body{margin:0}@media(max-width:600px){body{margin:0}}a{transition:color .2s}a:hover{color:red}@keyframes k{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){*{animation:none}}";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title><meta name="description" content="A studio for brands and websites in Leith."><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/style.css"></head><body><h1>Northlight</h1><p>Hello</p><script src="js/main.js"></script></body></html>`;
  const files = [{ path: "index.html", content: html }, { path: "css/style.css", content: css }, { path: "js/main.js", content: "document.querySelectorAll('.r').forEach(e=>new IntersectionObserver(()=>{}).observe(e));" }];
  const real = globalThis.fetch; let prompt = "";
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body) as { messages: { content: string }[] }; prompt = String(b.messages[0].content); return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: `=== FILE: index.html ===\n${html.replace("<p>Hello</p>", "<ul data-stagger=\"rise\"><li>a</li></ul><p>Hello</p>")}\n=== END FILE ===` }] }), { status: 200 }); }) as typeof fetch;
  try {
    const gaps = compareScans(scan({ blocks: Array.from({ length: 10 }, () => block()) }), scan({ blocks: [block()] }));
    const r = await fixLoop(files, { name: "Northlight" }, { rounds: 1, extra: gapChecks(gaps) });
    assert.match(prompt, /\[compare-sections\]/); assert.match(prompt, /never invent a fact to fill a section/);
    assert.match(r.notes.join(" "), /Fix pass 1: checks went from/);
    assert.ok(r.files.find((f) => f.path === "index.html")!.content.includes("data-stagger"), "a pass that addresses the gap is kept even though the file checks were already clean");
  } finally { globalThis.fetch = real; }
});
