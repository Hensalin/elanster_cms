import { test } from "node:test";
import assert from "node:assert/strict";
import { buildContract, contractText } from "../src/lib/contract";
import { deliveryReport } from "../src/lib/report";
import { renderCheck } from "../src/lib/rendercheck";
import { skillsFor } from "../src/lib/universal";
import { EXISTING_PROJECT, FUNCTIONAL, OUTPUT_TYPE, PAGE_COUNT, SOURCES } from "../src/lib/prompts";

const brief = { name: "Northlight Studio", kind: "design agency", about: "We design brands for small firms.", audience: "small firms", goals: ["get enquiries"], services: "Branding, websites", phone: "", email: "hello@northlight.test", address: "", pages: ["Home"], features: [], fidelity: "inspired", color: "#336699" } as never;

test("the contract keeps confirmed facts with a source, and never invents the rest", () => {
  const c = buildContract({ brief, refName: "Ref", refUrl: "https://ref.test", facts: "", hasCover: false, plan: { output_type: "web_application", integrations: ["sign-in", "payments"], assumptions: ["the studio works remotely"], missing: ["What are your prices?"], reference: { observed_sections: ["hero", "work"] } }, pages: [{ file: "index.html", name: "Home", purpose: "p", sections: ["hero"] }], assets: [{ path: "images/logo.png", about: "logo" }], existingText: "Old site text", existingUrl: "https://old.test" });
  assert.equal(c.business.type, "agency");
  assert.ok(c.business.confirmed_facts.every((f) => f.source), "every confirmed fact has a source");
  assert.ok(c.business.confirmed_facts.some((f) => f.fact.startsWith("Email: hello@northlight.test") && f.source === "customer brief"));
  assert.ok(!c.business.confirmed_facts.some((f) => /Phone|Address/.test(f.fact)), "empty fields are not facts");
  assert.ok(c.business.confirmed_facts.some((f) => f.source === "https://old.test"));
  assert.deepEqual(c.business.assumptions, ["the studio works remotely"]);
  assert.equal(c.technical_requirements.output_type, "web_application");
  assert.equal(c.technical_requirements.backend_required, true);
  assert.deepEqual(c.technical_requirements.integrations_not_configured, ["sign-in", "payments"]);
  assert.ok(c.reference.unavailable_information.length >= 2, "missing reference facts and picture are reported");
  assert.deepEqual(JSON.parse(contractText(c)).content.source_urls, ["https://old.test"]);
  const d = buildContract({ brief, refName: "Ref", facts: "x", hasCover: true, plan: { output_type: "nonsense" }, pages: [], assets: [] });
  assert.equal(d.technical_requirements.output_type, "marketing_website");
});

test("the report only claims tests that ran, and names the backend work not done", () => {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title></head><body><h1>Hi</h1></body></html>`;
  const files = [{ path: "index.html", content: page }];
  const none = deliveryReport(files, {}, [], [{ file: "index.html", name: "Home" }], { backend: { required: true, integrations: ["payments"], outputType: "web_application" } });
  assert.match(none, /TESTS NOT RUN\n- no browser was available/);
  assert.match(none, /NOT configured: payments/);
  assert.ok(!/in a real browser:/.test(none));
  const ran = deliveryReport(files, {}, [], [{ file: "index.html", name: "Home" }], { render: { available: true, checks: [], ran: ["mobile menu open and close"], notRun: ["form submission"] } });
  assert.match(ran, /in a real browser: mobile menu open and close/);
  assert.match(ran, /TESTS NOT RUN\n- form submission/);
});

test("the prompt text fixes and the stage rules are in place", () => {
  for (const kind of ["church website", "design agency"]) {
    const s = skillsFor(kind);
    assert.match(s, /4-6 named colours \(authored in oklch\)/);
    assert.match(s, /keeping the reference's order among the sections that suit/);
    assert.match(s, /Each image frame gets a flat tint/); assert.ok(!/placeholder frame/.test(s));
    assert.match(s, /Load sequence \(when the design calls for it\)/); assert.match(s, /Parallax \(only when/);
    assert.match(s, /the motion that suits this project is present/); assert.ok(!/the full motion system is present/.test(s));
    assert.match(s, /reliable system fallback stack/);
    assert.match(s, /their submission method really supports/);
    assert.match(s, /follows the customer's indexing preference/);
    assert.match(s, /Reproduce the visual language of a background/);
    assert.match(s, /Choose the schema type that fits the business and the page/);
  }
  assert.match(OUTPUT_TYPE, /never simulate a finished backend operation/); assert.match(OUTPUT_TYPE, /never put a secret key/);
  assert.match(PAGE_COUNT, /one page or several/); assert.match(SOURCES, /A fact without a source is an assumption/); assert.match(EXISTING_PROJECT, /keep its folder structure/);
  assert.match(FUNCTIONAL, /never show a success message for something that was not sent/);
});

test("real browser: the mobile menu and keyboard probe, when a browser is installed", async (t) => {
  const css = "body{margin:0;font:18px sans-serif}.skip-link{position:absolute;left:-999px}.skip-link:focus{left:0}a:focus-visible,button:focus-visible{outline:3px solid #036}nav{display:none}nav.open{display:block}";
  const js = "var b=document.getElementById('b'),n=document.getElementById('n');b.addEventListener('click',function(){var o=n.classList.toggle('open');b.setAttribute('aria-expanded',String(o))});";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/style.css"></head><body><a class="skip-link" href="#main">Skip to content</a><header><button id="b" aria-controls="n" aria-expanded="false">Menu</button><nav id="n"><a href="index.html">Home</a><a href="index.html">About</a></nav></header><main id="main"><h1>Northlight Studio</h1><p>${"We design brands for small firms and families. ".repeat(6)}</p></main><script src="js/main.js"></script></body></html>`;
  const r = await renderCheck([{ path: "index.html", content: html }, { path: "css/style.css", content: css }, { path: "js/main.js", content: js }], { shots: false });
  if (!r.available) return t.skip("no Chrome or Edge on this machine");
  const menu = r.checks.find((c) => c.id === "render-menu"); const kb = r.checks.find((c) => c.id === "render-keyboard");
  assert.equal(menu?.status, "ok", menu?.detail); assert.equal(kb?.status, "ok", kb?.detail);
  assert.ok(r.ran?.includes("mobile menu open and close")); assert.ok(r.ran?.some((x) => /320, 390, 768, 1024, 1440px/.test(x)));
  assert.ok(r.notRun?.some((x) => /form submission/.test(x)));
});
