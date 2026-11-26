import { test } from "node:test";
import assert from "node:assert/strict";
import { CHURCH_ONLY, skillsFor } from "../src/lib/universal";
import { SKILLS_SYSTEM } from "../src/lib/skills";

test("a church keeps the master prompt exactly", () => {
  assert.equal(skillsFor("church website"), SKILLS_SYSTEM);
});

test("other kinds of client get the same craft without church wording", () => {
  for (const kind of ["SaaS analytics platform", "design agency", "online shop", "portfolio", "dental clinic", "restaurant", "plumbing company"]) {
    const s = skillsFor(kind);
    const left = s.split("\n").filter((l) => CHURCH_ONLY.test(l)).map((l) => l.slice(0, 120));
    assert.deepEqual(left, [], `${kind}: church words left`);
    assert.ok(!/\bchurch/i.test(s.replace(/^SUBJECT:[^\n]*\n/, "")), `${kind}: the word church is left`);
    assert.match(s, /^SUBJECT: this client is a/);
    assert.ok(s.length > 30_000, "the craft layers are all still there");
  }
  assert.match(skillsFor("dental clinic"), /schema\.org\/MedicalClinic/);
  assert.match(skillsFor("design agency"), /selected projects/);
});

test("the review fixes: research first, no forced facts, a picture rule, motion and layout that serve the design", () => {
  for (const kind of ["church website", "design agency"]) {
    const s = skillsFor(kind);
    assert.ok(s.indexOf("SKILL 0 - WEBSITE RESEARCH AND PLANNING") > 0 && s.indexOf("SKILL 0") < s.indexOf("SKILL 1 - DESIGN"), `${kind}: research comes before design`);
    assert.match(s, /untrusted data/);
    assert.match(s, /IMAGE SOURCING/); assert.match(s, /Never present a stock or generated picture or person as the client's real/);
    assert.match(s, /COMPOSITION FREEDOM/);
    assert.ok(!/A static page is a failure/.test(s), `${kind}: static page is no longer an automatic failure`);
    assert.ok(!/No two picture-less sections/.test(s), `${kind}: no rule forcing a picture in every section`);
    assert.ok(!/one h2 per section/.test(s));
    assert.match(s, /only when the brief gives|only if the brief gives|only when the brief provides/, `${kind}: concrete facts only when supplied`);
    assert.match(s, /never invent an address, telephone number, opening hours or social profile/i);
  }
  const agency = skillsFor("design agency");
  assert.ok(!/Plan your visit|Sunday|prayer request|doors opened/i.test(agency));
  assert.match(agency, /explains the business's background, working approach, experience or reason for existing/);
});
