import { test } from "node:test";
import assert from "node:assert/strict";
import { SECTION_HINT, siteTypeOf } from "../src/lib/prompts";
import { deliveryReport } from "../src/lib/report";

test("the site type comes from the client's own words, not from church", () => {
  assert.equal(siteTypeOf("church website").id, "church");
  assert.equal(siteTypeOf("SaaS analytics platform").id, "saas");
  assert.equal(siteTypeOf("dental clinic").id, "healthcare");
  assert.equal(siteTypeOf("online shop for shoes").id, "ecommerce");
  assert.equal(siteTypeOf("plumbing company").id, "business");
  assert.equal(siteTypeOf(undefined).id, "business");
  assert.match(SECTION_HINT(siteTypeOf("agency")), /selected projects/);
  assert.ok(!/service times/.test(SECTION_HINT(siteTypeOf("agency"))), "an agency is not asked for service times");
});

test("the delivery report lists pages, gaps and what was not done", () => {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title></head><body><h1>Hi</h1></body></html>`;
  const r = deliveryReport([{ path: "index.html", content: page }], {}, ["Questions for the client (facts the sections need): What are your opening hours?", "Fix pass 1: checks went from 5 to 3 problem points (css/style.css)."], [{ file: "index.html", name: "Home" }]);
  assert.match(r, /PAGES\n- Home \(index\.html\)/);
  assert.match(r, /MISSING INFORMATION FROM THE CLIENT\n- What are your opening hours\?/);
  assert.match(r, /NOT DONE/);
  assert.match(r, /Fix pass 1/);
});
