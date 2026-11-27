import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { indexFactsOnly, indexFormFill, isProductIndex, parseProductIndex } from "../src/lib/productindex";
import { buildClaudePrompt } from "../src/lib/claudeprompt";
import { finalVerify } from "../src/lib/finalverify";
import { briefSchema } from "../src/lib/aibrief";
import type { Ref } from "../src/lib/framerrefs";

const example = readFileSync("../docs/product-index-example-daily-devotionals.md", "utf8");
const template = readFileSync("../docs/product-index-template.md", "utf8");

test("the filled example is read section by section", () => {
  assert.ok(isProductIndex(example));
  const { index: ix, missing, warnings } = parseProductIndex(example);
  assert.equal(ix.name, "Daily Devotionals");
  assert.equal(ix.kind, "SaaS app");
  assert.equal(ix.features.length, 8);
  assert.deepEqual(ix.features[0], { name: "Create Devotions", does: "Pick a template, then add the date, theme, Bible passage, thoughts and prayer.", screen: "Create devotion" });
  assert.deepEqual(ix.steps.map((s) => s.title), ["Choose a Template", "Write & Preview", "Approve & Publish"]);
  const editor = ix.roles.find((r) => r.name === "Editor")!;
  assert.deepEqual(editor.cannot, ["Publish content", "Manage users"]);
  assert.equal(editor.can.length, 4);
  assert.deepEqual(ix.trust.map((t) => t.title), ["Role-Based Access", "Approval Before Publishing", "Safe Templates"]);
  assert.equal(ix.screens.length, 5);
  assert.equal(ix.faq.length, 8);
  assert.equal(ix.pains.length, 3);
  assert.equal(ix.brand.color, "#8b4a2b");
  assert.equal(ix.sample.length, 3, "the SAMPLE DATA section is its own part, not taken for a screen");
  assert.equal(ix.proof.testimonials, "", '"none yet" counts as empty');
  assert.deepEqual(missing, ["8 Proof (fine to leave empty: those parts of the reference get other content)"]);
  assert.deepEqual(warnings, []);
});

test("the blank template is read as empty: placeholders are never taken for facts", () => {
  const { index: ix, understood, missing } = parseProductIndex(template);
  assert.deepEqual(understood, []);
  assert.equal(ix.name, "");
  assert.equal(ix.features.length, 0, "the <Feature name> placeholder block is not a feature");
  assert.ok(missing.includes("3 Features"));
});

test("the index fills the form", () => {
  const fill = indexFormFill(parseProductIndex(example).index);
  assert.equal(fill.name, "Daily Devotionals");
  assert.equal(fill.purpose, "SaaS app");
  assert.equal(fill.color, "#8b4a2b");
  assert.equal(fill.tone, "Minimal", "calm maps to the form's Minimal tone");
  assert.deepEqual(fill.goals, ["See the dashboard", "Sign in"]);
  assert.match(String(fill.services), /^Create Devotions\nContent Calendar/);
  assert.equal(fill.email, undefined, "an empty contact stays empty");
});

test("sample data is kept out of the facts the page is checked against", () => {
  const facts = indexFactsOnly(example);
  assert.ok(!/SAMPLE DATA|128 devotions/.test(facts));
  assert.ok(facts.includes("Who can sign in?"));
  assert.equal(indexFactsOnly("plain pasted text 128"), "plain pasted text 128", "text that is not an index is unchanged");
  const brief = briefSchema.parse({ name: "Daily Devotionals", kind: "app", about: "A web app for daily Bible devotions.", pages: ["Home"], email: "a@b.test" });
  const page = (inner: string) => [{ path: "index.html", content: `<!doctype html><html lang="en"><head><title>x</title></head><body><main><h1>Daily Devotionals</h1>${inner}<a href="mailto:a@b.test">a@b.test</a></main></body></html>` }];
  const claims = (inner: string) => finalVerify(page(inner) as never, brief, { existingText: example }).find((c) => c.id === "verify-claims")?.status;
  assert.notEqual(claims("<p>Teams publish 27% more each month.</p>"), "ok", "a sample figure (+27% in SAMPLE DATA) stated as a fact is flagged");
  assert.equal(claims('<div class="ui-sample"><span>Sample view</span><b>+27%</b></div>'), "ok", "inside a sample view it is fine");
});

test("the build prompt tells the agent how to use an index, and only when one is given", () => {
  const brief = briefSchema.parse({ name: "Daily Devotionals", kind: "SaaS app", about: "A web app for daily Bible devotions.", pages: ["Home"] });
  const ref = { name: "CoinCraft", url: "https://coincraft.webflow.io/", preview: "https://coincraft.webflow.io/" } as unknown as Ref;
  const withIx = buildClaudePrompt({ ref, brief, existing: example, hasLogo: false, ownImages: [] });
  assert.match(withIx, /THE CLIENT'S PRODUCT INDEX/);
  assert.match(withIx, /5 Roles or plans -> pricing layouts/);
  assert.match(withIx, /13 SAMPLE DATA is only for names, records and figures INSIDE mock-ups/);
  assert.ok(withIx.includes("### Approval Workflow"), "the whole index is in the prompt");
  const plain = buildClaudePrompt({ ref, brief, existing: "Our own words.", hasLogo: false, ownImages: [] });
  assert.doesNotMatch(plain, /PRODUCT INDEX/);
  assert.match(plain, /THE CLIENT'S EXISTING CONTENT/);
});
