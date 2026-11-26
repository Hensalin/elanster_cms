import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { safeDataUris, rawDataUris } from "../src/lib/htmlfix";
import { finalVerify } from "../src/lib/finalverify";
import { askAI } from "../src/lib/ai";
import { freshBuild } from "../src/lib/freshbuild";
import { shootUrl } from "../src/lib/rendercheck";

const fav = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' fill='#2563eb'/></svg>">`;
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title>${fav}</head><body><a href="#main">Skip to content</a><main id="main"><h1>FlowDesk</h1></main></body></html>`;

test("a favicon written as raw SVG in an address is encoded so no page parser leaks it as text", () => {
  assert.deepEqual(rawDataUris([{ path: "index.html", content: page }]), ["index.html"]);
  const r = safeDataUris([{ path: "index.html", content: page }, { path: "a.css", content: "x{background:url(data:image/svg+xml,<svg>)}" }]);
  assert.equal(r.fixed, 1);
  const html = r.files[0].content;
  assert.ok(!/href="data:[^"]*[<>]/.test(html), "no raw < or > left");
  assert.match(html, /href="data:image\/svg\+xml,%3Csvg xmlns='http:\/\/www\.w3\.org\/2000\/svg'/);
  assert.match(html, /fill='%232563eb'|fill='%23/);
  assert.equal(r.files[1].content, "x{background:url(data:image/svg+xml,<svg>)}", "other files are untouched");
  // a tag-end search no longer stops inside the address
  const tag = /<link[^>]*>/.exec(html)![0]; assert.ok(tag.endsWith('%3E">') || tag.endsWith('">'), tag.slice(-30)); assert.ok(tag.includes("viewBox='0 0 32 32'"));
  assert.deepEqual(safeDataUris(r.files).fixed, 0, "running it twice changes nothing");
  assert.equal(finalVerify([{ path: "index.html", content: page }], { name: "FlowDesk", pages: ["Home"] }).find((v) => v.id === "verify-markup")?.status, "fail");
  assert.equal(finalVerify(r.files, { name: "FlowDesk", pages: ["Home"] }).find((v) => v.id === "verify-markup")?.status, "ok");
});

test("a refused AI request says what the provider answered", async () => {
  process.env.ANTHROPIC_API_KEY = "t"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY;
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: { code: 400, message: "Request contains an invalid argument.", status: "INVALID_ARGUMENT" } }), { status: 400 })) as typeof fetch;
  try { await assert.rejects(askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10 }), /rejected the request: Request contains an invalid argument\./); }
  finally { globalThis.fetch = real; }
});

test("a failed design plan stops the build with the reason instead of making a generic site", async () => {
  process.env.ANTHROPIC_API_KEY = "t"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY; delete process.env.ALLOW_FALLBACK_PLAN;
  const real = globalThis.fetch; let aiCalls = 0;
  globalThis.fetch = (async (u: string) => { if (String(u).includes("anthropic")) { aiCalls++; return new Response(JSON.stringify({ error: { message: "Request contains an invalid argument." } }), { status: 400 }); } return new Response("no", { status: 404 }); }) as typeof fetch;
  try {
    const ref = { source: "framer", slug: "x", name: "Ref", categories: [], categoryLabels: [], tags: [], status: "", image: null, description: "", url: "https://example.com" } as never;
    const brief = { name: "FlowDesk", kind: "SaaS", about: "A project tool for small teams.", audience: "", goals: [], tone: "Professional", color: "#2563eb", mode: "Light", inspiration: "", pages: ["Home"], services: "", features: [], phone: "", email: "", address: "", whatsapp: "", social: "", language: "English", notes: "", pains: "", different: "", limits: "", fidelity: "close", imageStyle: "reference" } as never;
    await assert.rejects(freshBuild(ref, brief, {}), /could not make the design plan \(.*invalid argument/i);
    assert.equal(aiCalls, 3, "the plan is tried in three forms before giving up");
  } finally { globalThis.fetch = real; }
});

test("real browser: a live page is looked at from the top, scrolled and on a phone, with measured motion facts", async (t) => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>live</title><style>body{margin:0;font:18px sans-serif}header{position:sticky;top:0;height:56px;background:#eee}section{height:900px;border-bottom:1px solid #ccc}.pulse{animation:p 2s infinite}@keyframes p{50%{opacity:.5}}</style></head><body><header>nav</header><section class="pulse">one</section><section style="transform:translateY(0)">two</section><section>three</section><section>four</section></body></html>`;
  const srv = createServer((_q, res) => { res.setHeader("content-type", "text/html"); res.end(html); });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  try {
    const port = (srv.address() as { port: number }).port;
    const r = await shootUrl(`http://127.0.0.1:${port}/`, { allowLocal: true, slices: 1 });
    if (!r.available) return t.skip("no Chrome or Edge on this machine");
    assert.ok(!r.error, r.error);
    assert.equal(r.shots.length, 3, "desktop top, one scrolled view, one phone view");
    assert.ok(r.shots.every((s) => s.type === "image/jpeg" && s.b64.length > 1000));
    assert.notEqual(r.shots[0].b64, r.shots[1].b64, "scrolling changed what is on screen");
    assert.match(r.facts, /1 sticky parts/); assert.match(r.facts, /1 elements with CSS animation/); assert.match(r.facts, /4 sections/);
    assert.match(r.facts, /Nothing about motion that is not listed here was observed/);
    // a private or non-https address is refused unless a test allows it
    const bad = await shootUrl("http://127.0.0.1:1/"); assert.equal(bad.shots.length, 0); assert.match(bad.error ?? "", /https/);
  } finally { srv.close(); }
});

test("stock photo searches fit the kind of client, and sites carried by product screens get none", async () => {
  const { photoQueries } = await import("../src/lib/prompts");
  assert.deepEqual(photoQueries("SaaS project management tool"), []);
  assert.deepEqual(photoQueries("online shop"), []);
  assert.ok(photoQueries("Baptist church website").every((q) => /church/i.test(q)));
  assert.ok(photoQueries("dental clinic").every((q) => !/church|worship|prayer|congregation/i.test(q)));
  assert.ok(photoQueries("plumbing company").length > 0 && photoQueries("plumbing company").every((q) => !/worship|prayer/i.test(q)));
});
