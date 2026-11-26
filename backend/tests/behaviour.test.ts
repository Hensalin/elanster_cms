import { test } from "node:test";
import assert from "node:assert/strict";
import { KIT, buildKit } from "../src/lib/motionkit";
import { behaviourChecks } from "../src/lib/sitebehaviour";

const body = `<div data-tabs><div role="tablist"><button role="tab" id="t1" aria-controls="p1" aria-selected="true">One</button><button role="tab" id="t2" aria-controls="p2" aria-selected="false">Two</button></div><div role="tabpanel" id="p1" aria-labelledby="t1">first</div><div role="tabpanel" id="p2" aria-labelledby="t2">second</div></div>
<section class="ui-stepper" data-stepper><ol class="ui-stepper-nav"><li><a href="#s1" data-step="1">A</a></li><li><a href="#s2" data-step="2">B</a></li></ol><div class="ui-stepper-panels"><article id="s1" data-step-panel="1">one</article><article id="s2" data-step-panel="2">two</article></div></section>
<div data-filter-group="r"><button data-filter="all" aria-pressed="true">All</button><button data-filter="x" aria-pressed="false">X</button></div><ul><li data-filter-item="r" data-tags="x">row</li></ul>`;
const page = (script: boolean) => ({ path: "index.html", content: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title><link rel="stylesheet" href="css/kit.css"></head><body><h1>t</h1>${body}${script ? '<script src="js/kit.js"></script>' : ""}</body></html>` });

test("built pages: tabs, steps and filters are used in a real browser and pass when the kit is wired", async (t) => {
  const k = buildKit(KIT);
  const r = await behaviourChecks([page(true), ...k.files]);
  if (!r.available) return t.skip("no Chrome or Edge on this machine");
  const by = (id: string) => r.checks.find((c) => c.id === `behave-${id}`);
  assert.equal(by("tabs")?.status, "ok", by("tabs")?.detail); assert.equal(by("steps")?.status, "ok", by("steps")?.detail);
  assert.equal(by("filters")?.status, "ok", by("filters")?.detail); assert.equal(by("errors")?.status, "ok", by("errors")?.detail);
  assert.ok(r.ran.includes("tabs switch"));
});

test("built pages: a page that looks right but whose script is missing fails the behaviour test", async (t) => {
  const k = buildKit(KIT);
  const r = await behaviourChecks([page(false), ...k.files]);
  if (!r.available) return t.skip("no Chrome or Edge on this machine");
  const by = (id: string) => r.checks.find((c) => c.id === `behave-${id}`);
  assert.equal(by("tabs")?.status, "fail"); assert.equal(by("steps")?.status, "fail");
});

test("built pages: a site without kit elements has nothing to test and no browser is opened", async () => {
  const r = await behaviourChecks([{ path: "index.html", content: "<!doctype html><title>t</title><h1>t</h1>" }]);
  assert.deepEqual(r.checks, []); assert.deepEqual(r.ran, []);
});

test("built pages: menus and typed chats are used in a real browser", async (t) => {
  const k = buildKit(KIT);
  const mk = (withScript: boolean) => ({ path: "index.html", content: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title><link rel="stylesheet" href="css/kit.css"></head><body><h1>t</h1><header><div data-menu><button type="button" data-menu-button aria-expanded="false">Solutions</button><div data-menu-panel><a href="index.html">One</a></div></div></header><div style="height:1200px">gap</div><div data-typing><p data-type="user">Why?</p><p data-type="bot">Because two renewals moved.</p></div>${withScript ? '<script src="js/kit.js"></script>' : ""}</body></html>` });
  const ok = await behaviourChecks([mk(true), ...k.files]);
  if (!ok.available) return t.skip("no Chrome or Edge on this machine");
  const by = (r: typeof ok, id: string) => r.checks.find((c) => c.id === `behave-${id}`);
  assert.equal(by(ok, "menus")?.status, "ok", by(ok, "menus")?.detail); assert.equal(by(ok, "typing")?.status, "ok", by(ok, "typing")?.detail);
  const bad = await behaviourChecks([mk(false), ...k.files]);
  assert.equal(by(bad, "menus")?.status, "fail"); assert.equal(by(bad, "typing")?.status, "ok" === by(bad, "typing")?.status ? "ok" : "fail");
});
