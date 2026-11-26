import { test } from "node:test";
import assert from "node:assert/strict";
import { finalVerify, preserved } from "../src/lib/finalverify";
import { fixLoop } from "../src/lib/fixloop";
import { askAI } from "../src/lib/ai";

const brief = { name: "Northlight Studio", pages: ["Home", "Work", "Contact"], phone: "+44 20 7946 0958", email: "hello@northlight.test", address: "12 Mill Street, Leith", color: "#336699", about: "We design brands for small firms.", services: "Branding and websites", features: [] };
const page = (body: string, title = "Home") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>Northlight Studio</h1>${body}</body></html>`;
const good = [
  { path: "index.html", content: page(`<p>We design brands for small firms. Call <a href="tel:+442079460958">+44 20 7946 0958</a> or write to <a href="mailto:hello@northlight.test">hello@northlight.test</a>. 12 Mill Street, Leith.</p><a href="work.html">Work</a><a href="contact.html">Contact</a>`) },
  { path: "work.html", content: page("<p>Branding and websites for small firms in Leith.</p>", "Work") },
  { path: "contact.html", content: page(`<form action="mailto:hello@northlight.test"><label>Name<input name="n"></label><button type="submit">Send</button></form>`, "Contact") },
];
const status = (v: ReturnType<typeof finalVerify>, id: string) => v.find((x) => x.id === `verify-${id}`)?.status;

test("the final check passes a faithful site", () => {
  const v = finalVerify(good, brief);
  for (const id of ["pages", "name", "contacts-present", "links", "buttons", "forms", "claims"]) assert.equal(status(v, id), "ok", `${id}: ${v.find((x) => x.id === `verify-${id}`)?.detail}`);
});

test("the final check catches missing pages, lost contact details, dead links, loose forms, idle buttons and invented claims", () => {
  const bad = [
    { path: "index.html", content: page(`<p>Award-winning studio trusted by 500+ clients since 1998. Prices from $99.</p><a href="#">Work</a><button>Go</button><blockquote>This studio changed our whole business for the better, truly.</blockquote>`) },
    { path: "contact.html", content: page(`<form><input name="q"></form>`, "Contact") },
  ];
  const v = finalVerify(bad, brief);
  assert.equal(status(v, "pages"), "fail"); assert.match(v.find((x) => x.id === "verify-pages")!.detail, /Work/);
  assert.equal(status(v, "contacts-present"), "warn");
  assert.equal(status(v, "links"), "fail");
  assert.equal(status(v, "buttons"), "warn");
  assert.equal(status(v, "forms"), "warn");
  const claims = v.find((x) => x.id === "verify-claims")!;
  assert.equal(claims.status, "warn");
  for (const w of ["500+", "1998", "$99", "Award-winning"]) assert.match(claims.detail, new RegExp(w.replace(/[+$]/g, "\\$&"), "i"), `${w} flagged`);
  assert.match(claims.detail, /a quote/);
});

test("a number the client supplied is not flagged", () => {
  const b = { ...brief, about: "We have served 40 clients since 2012." };
  const v = finalVerify([{ path: "index.html", content: page("<p>40 clients served since 2012. Northlight Studio.</p>") }], { ...b, pages: ["Home"] });
  assert.equal(status(v, "claims"), "ok");
});

test("an AI pass that removes a page, a form, the email or most of the text is rejected", () => {
  assert.deepEqual(preserved(good, good, brief), []);
  const noPage = good.filter((f) => f.path !== "work.html");
  assert.match(preserved(good, noPage, brief).join(" "), /removed page/);
  const noForm = good.map((f) => (f.path === "contact.html" ? { ...f, content: page("<p>Contact us.</p>", "Contact") } : f));
  assert.match(preserved(good, noForm, brief).join(" "), /removed a form/);
  const noEmail = good.map((f) => ({ ...f, content: f.content.replace(/hello@northlight\.test/g, "") }));
  assert.match(preserved(good, noEmail, brief).join(" "), /email/);
  const long = [{ path: "index.html", content: page(`<p>${"We design brands for small firms and families. ".repeat(20)}</p>`) }];
  const gutted = [{ path: "index.html", content: page("<p>Short.</p>") }];
  assert.match(preserved(long, gutted, brief).join(" "), /% of the visible text/);
});

test("the fixer discards a pass that improves the checks but removes the client's phone number", async () => {
  process.env.ANTHROPIC_API_KEY = "t"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY;
  const css = "body{margin:0}.a{box-shadow:0 0 40px 10px rgba(120,0,255,.5)}.b{text-shadow:0 0 20px rgba(0,200,255,.8)}@media(max-width:600px){body{margin:0}}a{transition:color .2s}a:hover{color:red}@keyframes k{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){*{animation:none}}";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title><meta name="description" content="A studio for brands and websites in Leith."><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/style.css"></head><body><h1>Northlight Studio</h1><p>Call +44 20 7946 0958</p><script src="js/main.js"></script></body></html>`;
  const files = [{ path: "index.html", content: html }, { path: "css/style.css", content: css }, { path: "js/main.js", content: "document.querySelectorAll('.r').forEach(e=>new IntersectionObserver(()=>{}).observe(e));" }];
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: `=== FILE: css/style.css ===\n${css.replace(/box-shadow:[^}]*/, "box-shadow:0 4px 12px rgba(0,0,0,.1)").replace(/text-shadow:[^}]*/, "color:#222")}\n=== END FILE ===\n=== FILE: index.html ===\n${html.replace("<p>Call +44 20 7946 0958</p>", "<p>Hello</p>")}\n=== END FILE ===` }] }), { status: 200 })) as typeof fetch;
  try {
    const r = await fixLoop(files, { name: "Northlight Studio", phone: "+44 20 7946 0958" }, { rounds: 1 });
    assert.deepEqual(r.files, files);
    assert.match(r.notes.join(" "), /not used because it .*phone/);
  } finally { globalThis.fetch = real; }
});

test("AI client: errors are classified, an empty reply is retried or falls back, a wrong request stops", async () => {
  const real = globalThis.fetch; const calls: string[] = [];
  const setEnv = (a: boolean, g: boolean) => { if (a) process.env.ANTHROPIC_API_KEY = "t"; else delete process.env.ANTHROPIC_API_KEY; if (g) process.env.GEMINI_API_KEY = "t"; else delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY; delete process.env.AI_PROVIDER; };
  const ok = (text: string) => new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 100 } }), { status: 200 });
  const gem = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }), { status: 200 });
  try {
    // a bad key on the first provider: the second answers, and no time is wasted retrying
    setEnv(true, true);
    globalThis.fetch = (async (u: string) => { calls.push(String(u)); return String(u).includes("anthropic") ? new Response("no", { status: 401 }) : gem("from gemini"); }) as typeof fetch;
    assert.equal((await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10 })).text, "from gemini");
    assert.equal(calls.filter((c) => c.includes("anthropic")).length, 1, "a bad key is not retried");
    // a refused request (400) is not passed to another provider
    calls.length = 0;
    globalThis.fetch = (async (u: string) => { calls.push(String(u)); return new Response("bad", { status: 400 }); }) as typeof fetch;
    await assert.rejects(askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10 }), /rejected the request/);
    assert.deepEqual(calls.map((c) => (c.includes("anthropic") ? "a" : "g")), ["a"], "no fallback for a wrong request");
    // an empty reply from the first provider falls back to the next after the retries
    setEnv(true, true); calls.length = 0;
    globalThis.fetch = (async (u: string) => { calls.push(String(u)); return String(u).includes("anthropic") ? ok("   ") : gem("filled"); }) as typeof fetch;
    const r = await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10 });
    assert.equal(r.text, "filled");
    // usage is reported as the provider gave it
    setEnv(true, false);
    globalThis.fetch = (async () => ok("hello")) as typeof fetch;
    const u = await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10 });
    assert.deepEqual(u.usage, { input: 105, output: 2, cached: 100 });
  } finally { globalThis.fetch = real; }
});

test("figures inside a product mockup are exempt only when the page labels them as sample data", () => {
  const win = `<div class="ui-window"><b>68%</b> done, <b>41%</b> late, 7 of 9 on track</div>`;
  const labelled = page(`${win}<p class="ui-sample">Sample data. Illustrations.</p>`);
  const unlabelled = page(win);
  const b = { name: "Northlight Studio", pages: ["Home"] };
  assert.equal(finalVerify([{ path: "index.html", content: labelled }], b).find((x) => x.id === "verify-claims")?.status, "ok");
  const u = finalVerify([{ path: "index.html", content: unlabelled }], b).find((x) => x.id === "verify-claims");
  assert.equal(u?.status, "warn"); assert.match(u!.detail, /68%/);
  // a claim outside the mockup is still checked on a labelled page
  const outside = page(`${win}<p class="ui-sample">Sample data.</p><p>Trusted by 500+ clients.</p>`);
  assert.equal(finalVerify([{ path: "index.html", content: outside }], b).find((x) => x.id === "verify-claims")?.status, "warn");
});
