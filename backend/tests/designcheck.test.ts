import { test } from "node:test";
import assert from "node:assert/strict";
import { designChecks } from "../src/lib/designcheck";
import { LIBS, pickLibs, vendorTags } from "../src/lib/techcatalog";

const card = (n: number) => `<div class="card"><h3>T${n}</h3><p>x</p></div>`;
const sec = (h: string) => `<section><span class="pill">New</span><h2>${h}</h2><div class="grid">${[1, 2, 3].map(card).join("")}</div></section>`;
const slopSite = [
  { path: "index.html", content: `<html><body>${sec("A")}${sec("B")}${sec("C")}<div class="icon-circle"></div><div class="icon-circle"></div><div class="icon-circle"></div><p>🚀 ✨ 🙏</p></body></html>` },
  { path: "css/style.css", content: `.h{background:linear-gradient(90deg,#f0f,#0ff);-webkit-background-clip:text;color:transparent}.c{box-shadow:0 0 40px 10px rgba(120,0,255,.5)}.d{text-shadow:0 0 20px rgba(0,200,255,.8)}@keyframes float{from{transform:translateY(0)}to{transform:translateY(-10px)}}.blob{}` + Array.from({ length: 9 }, (_, i) => `.r${i}{border-radius:28px}`).join("") + Array.from({ length: 7 }, () => ".g{background:linear-gradient(red,blue)}").join("") },
];

test("a template-looking site trips the AI-look checks", () => {
  const warned = designChecks(slopSite).filter((c) => c.status === "warn").map((c) => c.id);
  for (const id of ["gradient-text", "glow", "gradients", "floating", "radius", "same-grid", "pills", "emoji", "icon-circles"]) assert.ok(warned.includes(`slop-${id}`), `${id} should warn`);
});

test("a restrained site passes, and a picture scrim gradient is allowed", () => {
  const clean = [
    { path: "index.html", content: `<html><body><section><h2>About</h2><p>text</p></section><section><h2>Visit</h2><ul><li>a</li><li>b</li></ul></section></body></html>` },
    { path: "css/style.css", content: "body{margin:0}.btn{border-radius:6px}.hero{background:linear-gradient(rgba(0,0,0,.4),rgba(0,0,0,.4)),url(a.jpg)}.c{box-shadow:0 8px 30px rgba(0,0,0,.12)}" },
  ];
  assert.deepEqual(designChecks(clean).filter((c) => c.status !== "ok"), []);
});

test("library picks: unknown names dropped, ScrollTrigger brings GSAP, one reveal system only", () => {
  assert.deepEqual(pickLibs(["ScrollTrigger", "nope", "swiper"]).map((l) => l.id), ["gsap", "scrolltrigger", "swiper"]);
  assert.deepEqual(pickLibs(["aos", "gsap"]).map((l) => l.id), ["gsap"]);
  assert.deepEqual(pickLibs("gsap"), []);
  assert.ok(LIBS.every((l) => /^https:\/\/cdn\.jsdelivr\.net\/npm\/[\w.@-]+@\d+\.\d+\.\d+\//.test(l.js[0])), "every library is pinned to an exact version");
});

test("vendor tags load libraries before the site's own script, styles first", () => {
  const t = vendorTags([
    { path: "js/vendor/ScrollTrigger.min.js", content: "" }, { path: "js/vendor/gsap.min.js", content: "" }, { path: "css/vendor/swiper-bundle.min.css", content: "" },
  ]);
  assert.ok(t.body.indexOf("gsap.min.js") < t.body.indexOf("ScrollTrigger.min.js"));
  assert.match(t.head, /swiper-bundle\.min\.css/);
});

test("copyright, trademark and arrow signs are not counted as emoji", () => {
  const page = (n: number) => ({ path: `p${n}.html`, content: `<html><body><footer>© 2026 Acme® Plan™ Back to top ↑ ↔</footer></body></html>` });
  const r = designChecks([page(1), page(2), page(3)]);
  assert.equal(r.find((c) => c.id === "slop-emoji")?.status, "ok");
  const real = designChecks([{ path: "index.html", content: "<html><body><p>🚀 ✨ ❤️</p></body></html>" }]);
  assert.equal(real.find((c) => c.id === "slop-emoji")?.status, "warn");
});
