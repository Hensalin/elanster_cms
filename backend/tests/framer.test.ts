import { test } from "node:test";
import assert from "node:assert/strict";
import { framerStatic, isFramer, STATIC_JS } from "../src/lib/framerstatic";
import { cleanClone, staticNotes } from "../src/lib/cloneclean";
import { brandSwap } from "../src/lib/clonebrand";
import { relabelMenu, setAnchorText } from "../src/lib/pagemanager";

const FRAMER_PAGE = `<!doctype html><html><head><link rel="modulepreload" href="https://framerusercontent.com/sites/x/chunk.mjs"><meta name="framer-search-index" content="https://framerusercontent.com/sites/x/searchIndex.json">
<script async src="https://events.framer.com/script?v=2"></script></head><body>
<div data-framer-name="Nav container"><a href="./"><div><img src="https://framerusercontent.com/images/abc.svg" alt="Accrue"></div></a><div data-framer-name="Hamburger"></div></div>
<div data-framer-name="Mobile Nav Links" style="opacity:0"><a href="./">Home</a></div>
<h1><span style="display:inline-block;opacity:0.001;transform:translateX(0px) translateY(0px)">Hello</span></h1>
<ul class="strip"><li class="ticker-item"><img src="a.png" alt="A logo"></li><li class="ticker-item"><img src="b.png" alt="A logo"></li><li class="ticker-item"><img src="c.png" alt="A logo"></li></ul>
<div data-framer-name="Question 1"></div><div data-framer-name="Closed"></div>
<p>© 2026 Built by Someone exclusively for Framer</p><a href="https://framer.com">Get Template</a><div data-framer-name="Buy Template - Delete"><div><p>Get Template</p></div></div>
<script type="framer/handover" id="__framer__handoverData">[1,2]</script>
<script type="module" async data-framer-bundle="main" src="https://framerusercontent.com/sites/x/script_main.mjs"></script>
</body></html>`;

test("a Framer copy becomes plain HTML/CSS/JS", () => {
  assert.ok(isFramer(FRAMER_PAGE));
  const { files, report } = framerStatic([{ path: "index.html", content: FRAMER_PAGE }]);
  const html = files.find((f) => f.path === "index.html")!.content;
  assert.doesNotMatch(html, /data-framer-bundle|framer\/handover|modulepreload|\.mjs|framer-search-index/);
  assert.match(html, /<script src="js\/static-motion\.js"><\/script>/);
  assert.match(html, /<noscript><style>\[style\*="opacity:0\.001"\]/);
  assert.ok(files.some((f) => f.path === "js/static-motion.js" && f.content === STATIC_JS));
  assert.equal(report.pages, 1); assert.ok(report.scripts >= 4);
  assert.ok(report.lost.some((l) => /FAQ/.test(l)));
  // a page that is not Framer is left alone
  const plain = framerStatic([{ path: "index.html", content: "<html><body><p>Hi</p></body></html>" }]);
  assert.equal(plain.report.pages, 0); assert.equal(plain.files.length, 1);
});

test("the static script parses and its regexes are real regexes", () => {
  assert.doesNotThrow(() => new Function(STATIC_JS));
  assert.match(STATIC_JS, /\/opacity:\\s\*0\\\.001\//);
});

test("cleaning removes Framer's tracker, the maker's credit and the template button, and reports the conversion", () => {
  const { files, report } = cleanClone([{ path: "index.html", content: FRAMER_PAGE }, { path: "css/site.css", content: "body{}" }]);
  const html = files.find((f) => f.path === "index.html")!.content;
  assert.doesNotMatch(html, /events\.framer\.com/);
  assert.doesNotMatch(html, /exclusively for Framer/);
  assert.doesNotMatch(html, /Get Template/);
  assert.ok(report.framer && report.framer.pages === 1);
  assert.match(staticNotes(report).join(" "), /plain HTML, CSS and JS/);
  assert.match(staticNotes(report, files).join(" "), /closed FAQ answers/, "a kept page's loss is reported");
  assert.doesNotMatch(staticNotes(report, [{ path: "pricing.html", content: "" }]).join(" "), /could not be copied/, "a removed page's loss is not");
});

test("renaming a menu entry changes its words, never its markup", () => {
  const nav = (label: string) => `<header><nav><a href="index.html">Home</a><a class="link" href="pricing.html"><div class="box" data-x="1"><!--$--><div><canvas></canvas></div><!--/$--></div><div class="rich"><p>${label}</p></div><div class="hover"><p>Get in touch</p></div></a></nav></header>`;
  const files = [{ path: "index.html", content: `<html><body>${nav("Pricing")}<main><h1>Hi</h1></main></body></html>` }, { path: "pricing.html", content: `<html><body>${nav("Pricing")}<h1>P</h1></body></html>` }];
  const withButton = files.map((f) => ({ ...f, content: f.content.replace("</nav>", '<a href="pricing.html" data-framer-name="Light" data-border="true"><p>Book a demo</p></a></nav>') }));
  assert.match(relabelMenu(withButton, "pricing.html", "Plans")[0].content, /<p>Book a demo<\/p>/, "a menu button keeps its words");
  const out = relabelMenu(files, "pricing.html", "Plans")[0].content;
  const bal = (s: string) => (s.match(/<div\b/g) ?? []).length - (s.match(/<\/div>/g) ?? []).length;
  assert.equal(bal(out), 0, "no opening tag is cut");
  assert.match(out, /<div class="box" data-x="1"><!--\$--><div><canvas><\/canvas><\/div><!--\/\$--><\/div>/);
  assert.match(out, /<p>Plans<\/p><\/div><div class="hover"><p>Plans<\/p>/);
  assert.match(out, /<a href="index\.html">Home<\/a>/);
  assert.equal(setAnchorText('<a href="x"><svg><title>i</title></svg></a>', "New"), '<a href="x"><svg><title>i</title></svg></a>', "an icon-only link is left alone");
});

test("the site logo is swapped, a strip of customer logos is not", () => {
  const brief = { name: "FlowDesk", about: "A tool.", address: "" } as never;
  const { files } = brandSwap([{ path: "index.html", content: FRAMER_PAGE }], brief, { refName: "Accrue" });
  const html = files[0].content;
  assert.doesNotMatch(html, /images\/abc\.svg/, "the logo in the nav became the client's name");
  assert.equal((html.match(/brand-wordmark/g) ?? []).length, 1);
  assert.match(html, /a\.png/); assert.match(html, /c\.png/);
  // a product picture whose description mentions the name is not the logo
  const shot = FRAMER_PAGE.replace("<h1>", '<div><img src="shot.png" alt="The Accrue app showing tasks and workload"></div><h1>');
  assert.match(brandSwap([{ path: "index.html", content: shot }], brief, { refName: "Accrue" }).files[0].content, /shot\.png/);
});
