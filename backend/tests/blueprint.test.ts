import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openBrowser, withServedSite } from "../src/lib/rendercheck";
import { blueprintText, readBlueprint, type Blueprint } from "../src/lib/refblueprint";
import { buildClaudePrompt } from "../src/lib/claudeprompt";
import { briefSchema } from "../src/lib/aibrief";
import type { Ref } from "../src/lib/framerrefs";

// a small page in the way builders write them: a hero with a split two-tone heading, a phone and floating cards; three steps; plans with ticks; an FAQ; a dark footer
const page = `<!doctype html><html><head><style>
body{margin:0;font-family:sans-serif} section,footer{padding:80px 40px;position:relative} .t{font-size:64px;font-weight:700;margin:0} .c{color:#8241ff}
.pill{display:inline-block;border:1px solid #ccc;border-radius:99px;padding:6px 12px;font-size:14px}
.row{display:flex;gap:24px} .card{width:300px;height:200px;border:1px solid #ddd} .phone{width:320px;height:640px;border-radius:40px;background:#111;margin:auto}
.float{position:absolute;width:260px;height:120px;box-shadow:0 8px 30px rgba(0,0,0,.2);background:#fff} footer{background:#00234b;color:#fff;height:300px}
</style></head><body>
<section style="text-align:center;height:1100px"><span class="pill">Built for small teams</span><div><h1 class="t">Take Control</h1><div class="t c">Of Your Money</div></div><p>Lead text here.</p><a href="#" style="display:inline-block;padding:12px 20px;border-radius:30px;background:#8241ff;color:#fff">Get started</a>
  <div class="phone"></div><div class="float" style="left:40px;top:500px">Balance $5</div><div class="float" style="right:40px;top:520px">Spending</div></section>
<section style="text-align:center"><h2 class="t">Simplified In Just</h2><div class="t c">Three Steps</div><div class="row"><div class="card"><img alt="" width="60" height="60"><h3>One</h3><p>a</p></div><div class="card"><h3>Two</h3><p>b</p></div><div class="card"><h3>Three</h3><p>c</p></div></div></section>
<section><h2 class="t">Choose The Plan</h2><div class="row"><div class="card"><h3>Starter</h3><p>$10 / month</p><ul><li class="check">a</li><li class="check">b</li><li class="cross">c</li></ul></div><div class="card"><h3>Pro</h3><p>$20</p><ul><li class="check">a</li><li class="check">b</li><li class="check">c</li></ul></div><div class="card"><h3>Team</h3><p>$30</p><ul><li class="check">a</li><li>b</li><li>c</li></ul></div></div></section>
<section><h2 class="t">Common Questions</h2><details><summary>Q1</summary>A1</details><details><summary>Q2</summary>A2</details></section>
<footer><p>Footer</p></footer></body></html>`;

test("the blueprint reads sections, split two-tone headings, repeated cards, a phone with floating cards, ticks and an accordion from a real page", { timeout: 90_000 }, async () => {
  const b = await openBrowser(mkdtempSync(join(tmpdir(), "bp-test-")), true);
  if (!b) { console.log("no browser here: skipped"); return; }
  try {
    const { bp, text } = await withServedSite([{ path: "index.html", content: page }], (base) => readBlueprint(b, `${base}/index.html`));
    assert.equal(bp.sections.length, 5, text);
    const [hero, steps, plans, faq, foot] = bp.sections;
    assert.equal(hero.heading?.text, "Take Control Of Your Money", "a heading split over two lines is read as one");
    assert.ok(hero.heading?.accents.some((a) => /Of Your Money \(#8241ff\)/.test(a)), "the coloured line is an accent");
    assert.match(hero.eyebrow ?? "", /Built for small teams \(pill, outlined\)/);
    assert.ok(hero.media.some((m) => /PHONE/.test(m)), "the phone mock-up is named");
    assert.ok(hero.media.some((m) => /2 floating card/.test(m)), "the floating cards are counted");
    assert.match(hero.buttons.join(" "), /"Get started" \(pill, filled #8241ff\)/);
    assert.ok(steps.groups.some((g) => g.n === 3), "three step cards");
    assert.ok(plans.controls.some((c) => /ticked list with crosses/.test(c)), "ticks and crosses");
    assert.ok(faq.controls.some((c) => /accordion/.test(c)));
    assert.equal(foot.dark, true);
    assert.match(text, /^BLUEPRINT OF THE REFERENCE/);
    assert.match(text, /never use them as the client's content/);
  } finally { await b.close(); }
});

test("the blueprint text names each section with its parts", () => {
  const bp: Blueprint = { url: "x", height: 2000, libs: ["GSAP"], sections: [{ i: 1, y: 0, h: 900, tag: "section", cls: "hero", ground: "#ffffff", dark: false, gradient: false, layout: "centred heading", eyebrow: "New (pill)", heading: { tag: "H1", text: "Take Control", size: 90, weight: 700, accents: ["Control (#8241ff)"], align: "center" }, groups: [{ n: 3, w: 300, h: 200, has: ["icon", "title"], sample: "One" }], media: ["PHONE mock-up"], controls: ["3 tabs"], motion: ["sticky part"], buttons: [] }] };
  const t = blueprintText(bp);
  for (const s of ["S1 <section.hero> at 0px", "label above heading: New (pill)", "accent words: Control (#8241ff)", "repeated: 3 x 300x200 blocks, each with icon, title", "PHONE mock-up", "controls: 3 tabs", "motion: sticky part", "motion made with GSAP"]) assert.ok(t.includes(s), s);
});

test("the prompt asks for a component map from the blueprint and a side-by-side check of every section", () => {
  const brief = briefSchema.parse({ name: "FlowDesk", kind: "SaaS tool", about: "A tool for small teams.", pages: ["Home"], email: "a@b.test" });
  const p = buildClaudePrompt({ ref: { name: "Accrue", url: "https://accrue.framer.ai/", preview: "https://accrue.framer.ai/" } as unknown as Ref, brief, hasLogo: false, ownImages: [] });
  assert.match(p, /COMPONENT MAP/);
  assert.match(p, /a plan list with ticks and crosses can become roles/);
  assert.match(p, /compare_sections for EVERY pair/);
  assert.match(p, /the component map as built/);
});

test("the motion kit's fallback blue is not taken for the site's main colour", async () => {
  const { brandCheck } = await import("../src/lib/brand");
  const files = [
    { path: "css/kit.css", content: ".a{color:var(--accent,#2563eb)}.b{background:var(--accent,#2563eb)}.c{border-color:var(--accent, #2563eb)}" },
    { path: "css/style.css", content: ":root{--accent:#8b4a2b}.btn{background:#8b4a2b}.x{color:var(--accent,#2563eb)}" },
  ];
  assert.equal(brandCheck(files, "#8b4a2b").status, "ok");
});

test("a figure inside a box marked as a sample view is not checked as a claim", async () => {
  const { finalVerify } = await import("../src/lib/finalverify");
  const brief = briefSchema.parse({ name: "Daily Devotionals", kind: "app", about: "An app for daily devotions.", pages: ["Home"], email: "a@b.test" });
  const page = (inner: string) => [{ path: "index.html", content: `<!doctype html><html lang="en"><head><title>x</title></head><body><main><h1>Daily Devotionals</h1><p>An app for daily devotions.</p>${inner}<a href="mailto:a@b.test">a@b.test</a></main></body></html>` }];
  const claims = (inner: string) => finalVerify(page(inner) as never, brief).find((c) => c.id === "verify-claims");
  assert.equal(claims(`<div class="float ui-sample"><span>Sample view</span><b>+27%</b></div>`)?.status, "ok");
  assert.notEqual(claims(`<p>Teams grow 27% faster.</p>`)?.status, "ok", "the same figure in the page's own words is still checked");
});
