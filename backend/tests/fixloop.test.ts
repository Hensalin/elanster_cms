import { test } from "node:test";
import assert from "node:assert/strict";
import { fixLoop } from "../src/lib/fixloop";
import { designChecks } from "../src/lib/designcheck";

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title><meta name="description" content="A church website for the neighbourhood and its families."><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/style.css"></head><body><h1>Hi</h1><p>Welcome friends</p><script src="js/main.js"></script></body></html>`;
const js = "document.querySelectorAll('.r').forEach(e=>new IntersectionObserver(()=>{}).observe(e));";
const glowCss = "body{margin:0}.a{box-shadow:0 0 40px 10px rgba(120,0,255,.5)}.b{text-shadow:0 0 20px rgba(0,200,255,.8)}@media(max-width:600px){body{margin:0}}a{transition:color .2s}a:hover{color:red}@keyframes k{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){*{animation:none}}";
const files = () => [{ path: "index.html", content: page }, { path: "css/style.css", content: glowCss }, { path: "js/main.js", content: js }];

function stubAI(reply: (prompt: string) => string) {
  process.env.ANTHROPIC_API_KEY = "test"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY;
  const real = globalThis.fetch;
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
    const body = JSON.parse(init.body) as { messages: { content: string }[] };
    return new Response(JSON.stringify({ content: [{ type: "text", text: reply(String(body.messages[0].content)) }], stop_reason: "end_turn" }), { status: 200 });
  }) as typeof fetch;
  return () => { globalThis.fetch = real; };
}

test("fix loop keeps a pass that removes the glows", async () => {
  assert.ok(designChecks(files()).some((c) => c.id === "slop-glow" && c.status === "warn"));
  const done = stubAI(() => `=== FILE: css/style.css ===\n${glowCss.replace(/box-shadow:[^}]*/, "box-shadow:0 4px 12px rgba(0,0,0,.1)").replace(/text-shadow:[^}]*/, "color:#222")}\n=== END FILE ===`);
  try {
    const r = await fixLoop(files(), {}, { rounds: 1 });
    assert.ok(!designChecks(r.files).some((c) => c.id === "slop-glow" && c.status === "warn"));
    assert.match(r.notes.join(" "), /Fix pass 1: checks went from/);
  } finally { done(); }
});

test("fix loop discards a pass that makes things worse or breaks the files", async () => {
  const done = stubAI(() => `=== FILE: css/style.css ===\n${glowCss}.c{box-shadow:0 0 50px 9px rgba(1,2,3,.5)}\n=== END FILE ===\n=== FILE: index.html ===\n<h1>x</h1>\n=== END FILE ===`);
  try {
    const before = files();
    const r = await fixLoop(before, {}, { rounds: 1 });
    assert.deepEqual(r.files, before);
    assert.match(r.notes.join(" "), /did not improve/);
  } finally { done(); }
});
