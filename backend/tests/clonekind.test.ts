import { test } from "node:test";
import assert from "node:assert/strict";
import { attrSystem, rewriteSystem, yourKind } from "../src/lib/clonerewrite";
import { rewriteLinks } from "../src/lib/refclone";

const CHURCHY = /church|pastor|worship|sermon|congregation|ministr|prayer|parish|denomination|service time/i;

test("the copy step's AI instructions fit the client's kind of business", () => {
  for (const kind of ["SaaS project management tool", "Dental clinic", "Design agency", "Bakery"]) {
    const sys = rewriteSystem(kind); const hit = sys.split("\n").find((l) => CHURCHY.test(l));
    assert.equal(hit, undefined, `${kind}: ${hit}`);
    assert.match(sys, new RegExp(`one specific client \\(${kind}\\)`));
    assert.doesNotMatch(attrSystem(kind), CHURCHY);
  }
  assert.match(rewriteSystem("SaaS project management tool"), /pricing plans/, "the sections of that kind of site are named");
  // a church keeps its own instructions word for word
  assert.match(rewriteSystem("Baptist church"), /one specific church/);
  assert.match(rewriteSystem("Baptist church"), /service time/);
  assert.match(attrSystem("Baptist church"), /pastor/);
});

test("the progress line names the client's kind", () => {
  assert.equal(yourKind("Baptist church"), "your church");
  assert.equal(yourKind("SaaS project management tool"), "your project management tool");
  assert.equal(yourKind(""), "your business");
});

test("page links are swapped only where a link stands", () => {
  const pairs: [string, string][] = [["pricing", "pricing.html"], ["/pricing", "pricing.html"], ["integrations", "integrations.html"], ["https://demo.test/pricing", "pricing.html"]];
  const html = `<a href="./pricing">Pricing</a><a href="/pricing#faq">FAQ</a><a href="https://demo.test/pricing?x=1">P</a><p>Read-only integrations for pricing teams</p>
<script type="application/ld+json">{"url":"pricing","description":"data integrations, pricing"}</script><a href="pricing.html">done</a>`;
  const out = rewriteLinks(html, pairs);
  assert.match(out, /<a href="pricing\.html">Pricing<\/a>/);
  assert.match(out, /href="pricing\.html#faq"/);
  assert.match(out, /href="pricing\.html">P</);
  assert.match(out, /<p>Read-only integrations for pricing teams<\/p>/, "visible text is never touched");
  assert.match(out, /"url":"pricing\.html","description":"data integrations, pricing"/);
  assert.doesNotMatch(out, /\.html\.html/);
  assert.equal(rewriteLinks(out, pairs), out, "running it twice changes nothing");
});
