import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "../src/lib/agent";
import { agentRefine } from "../src/lib/agentrefine";
import { designChecks } from "../src/lib/designcheck";

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title><meta name="description" content="A church website for the neighbourhood and its families."><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/style.css"></head><body><h1>Hi</h1><p>Welcome friends</p><script src="js/main.js"></script></body></html>`;
const js = "document.querySelectorAll('.r').forEach(e=>new IntersectionObserver(()=>{}).observe(e));";
const css = "body{margin:0}.a{box-shadow:0 0 40px 10px rgba(120,0,255,.5)}.b{text-shadow:0 0 20px rgba(0,200,255,.8)}@media(max-width:600px){body{margin:0}}a{transition:color .2s}a:hover{color:red}@keyframes k{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){*{animation:none}}";
const files = () => [{ path: "index.html", content: page }, { path: "css/style.css", content: css }, { path: "js/main.js", content: js }];

type Handler = (body: Record<string, unknown>, n: number) => unknown;
function stubFetch(h: Handler) {
  const real = globalThis.fetch; let n = 0; const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body); bodies.push(b); return new Response(JSON.stringify(h(b, n++)), { status: 200 }); }) as typeof fetch;
  return { bodies, restore: () => { globalThis.fetch = real; } };
}
const useAnthropic = () => { process.env.ANTHROPIC_API_KEY = "t"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY; };
const useGemini = () => { process.env.GEMINI_API_KEY = "t"; delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY; };

test("agent (Anthropic): checks, fixes a file, sees the result, then finishes; the fix is kept", async () => {
  useAnthropic();
  const fixed = css.replace(/box-shadow:[^}]*/, "box-shadow:0 4px 12px rgba(0,0,0,.1)").replace(/text-shadow:[^}]*/, "color:#222");
  const s = stubFetch((_b, n) => n === 0
    ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "run_checks", input: {} }] }
    : n === 1 ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "b", name: "write_file", input: { path: "css/style.css", content: fixed } }] }
    : n === 2 ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "c", name: "run_checks", input: {} }] }
    : { stop_reason: "end_turn", content: [{ type: "text", text: "Removed the glows." }] });
  try {
    const r = await agentRefine(files(), { name: "X", color: "#336699" } as never, { refName: "Ref", render: false });
    assert.equal(s.bodies.length, 4);
    assert.ok(!designChecks(r.files).some((c) => c.id === "slop-glow" && c.status === "warn"));
    assert.match(r.notes.join(" "), /Refinement agent: 1 file write/);
    // the tool result of step 2 was sent back to the model
    const lastMsgs = s.bodies[3].messages as { role: string; content: { type: string }[] }[];
    assert.ok(lastMsgs.some((m) => m.role === "user" && Array.isArray(m.content) && m.content.some((c) => c.type === "tool_result")));
  } finally { s.restore(); }
});

test("agent refuses unsafe writes and discards a pass that makes the checks worse", async () => {
  useAnthropic();
  const s = stubFetch((_b, n) => n === 0
    ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "write_file", input: { path: "index.html", content: page.replace("<script src=\"js/main.js\">", "<script src=\"https://evil.example/x.js\">") } }, { type: "tool_use", id: "b", name: "write_file", input: { path: "js/vendor/gsap.min.js", content: "x" } }, { type: "tool_use", id: "c", name: "write_file", input: { path: "css/style.css", content: css + ".c{box-shadow:0 0 50px 9px rgba(1,2,3,.5)}.d{box-shadow:0 0 50px 9px rgba(1,2,3,.5)}@keyframes float{from{opacity:0}to{opacity:1}}" } }] }
    : { stop_reason: "end_turn", content: [{ type: "text", text: "done" }] });
  try {
    const before = files();
    const r = await agentRefine(before, { name: "X", color: "#336699" } as never, { refName: "Ref", render: false });
    assert.deepEqual(r.files, before);
    const toolResult = JSON.stringify(s.bodies[1].messages);
    assert.match(toolResult, /outside script/);
    assert.match(toolResult, /only write the site's own/);
    assert.match(r.notes.join(" "), /worse/);
  } finally { s.restore(); }
});

test("agent (Gemini): function calls are answered and the model's own parts are echoed back", async () => {
  useGemini();
  const calls: string[] = [];
  const s = stubFetch((_b, n) => n === 0
    ? { candidates: [{ content: { parts: [{ functionCall: { name: "ping", args: { v: 1 } }, thoughtSignature: "sig-1" }] } }] }
    : { candidates: [{ content: { parts: [{ text: "all good" }] } }] });
  try {
    const r = await runAgent({ system: "s", task: "t", maxSteps: 4, tools: [{ name: "ping", description: "d", parameters: { type: "object", properties: {} }, run: async (a) => { calls.push(JSON.stringify(a)); return { text: "pong" }; } }] });
    assert.equal(r.stopped, "done"); assert.equal(r.text, "all good"); assert.deepEqual(calls, ['{"v":1}']);
    const sent = JSON.stringify(s.bodies[1].contents);
    assert.match(sent, /sig-1/); assert.match(sent, /"functionResponse":\{"name":"ping","response":\{"result":"pong"\}\}/);
  } finally { s.restore(); }
});

test("agent stops at the step limit", async () => {
  useAnthropic();
  const s = stubFetch(() => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "ping", input: {} }] }));
  try {
    const r = await runAgent({ system: "s", task: "t", maxSteps: 3, tools: [{ name: "ping", description: "d", parameters: { type: "object", properties: {} }, run: async () => ({ text: "pong" }) }] });
    assert.equal(r.stopped, "steps"); assert.equal(s.bodies.length, 3);
  } finally { s.restore(); }
});

test("agent (OpenAI-style, e.g. Grok): tool calls are answered and pictures follow as a user message", async () => {
  delete process.env.ANTHROPIC_API_KEY; delete process.env.GEMINI_API_KEY;
  process.env.OPENAI_COMPAT_API_KEY = "t"; process.env.OPENAI_COMPAT_BASE_URL = "https://api.x.ai/v1/"; process.env.OPENAI_COMPAT_MODEL = "m"; process.env.AGENT_PROVIDER = "compat";
  const s = stubFetch((_b, n) => n === 0
    ? { choices: [{ message: { content: null, tool_calls: [{ id: "c1", function: { name: "look", arguments: "{\"w\":390}" } }] }, finish_reason: "tool_calls" }] }
    : { choices: [{ message: { content: "looks fine" }, finish_reason: "stop" }] });
  try {
    const r = await runAgent({ system: "s", task: "t", maxSteps: 4, tools: [{ name: "look", description: "d", parameters: { type: "object", properties: {} }, run: async (a) => ({ text: `w=${a.w}`, images: [{ type: "image/png", b64: "AAAA" }] }) }] });
    assert.equal(r.stopped, "done"); assert.equal(r.text, "looks fine");
    const sent = JSON.stringify(s.bodies[1].messages);
    assert.match(sent, /"role":"tool","tool_call_id":"c1","content":"w=390"/); assert.match(sent, /data:image\/png;base64,AAAA/);
  } finally { s.restore(); delete process.env.AGENT_PROVIDER; delete process.env.OPENAI_COMPAT_API_KEY; }
});

test("agent: a model that wants to stop early is sent back while beforeFinish has work, then may finish", async () => {
  useAnthropic();
  let asked = 0;
  const s = stubFetch((_b, n) => n === 0 || n === 1
    ? { stop_reason: "end_turn", content: [{ type: "text", text: "Done." }] }
    : n === 2 ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "check", input: {} }] }
    : { stop_reason: "end_turn", content: [{ type: "text", text: "Checked everything." }] });
  try {
    let checked = false;
    const r = await runAgent({ system: "s", task: "t", tools: [{ name: "check", description: "check", parameters: { type: "object", properties: {} }, run: async () => { checked = true; return { text: "ok" }; } }],
      beforeFinish: async () => { asked++; return checked ? null : "NOT FINISHED YET: call check."; }, maxNudges: 3 });
    assert.equal(r.stopped, "done");
    assert.equal(r.text, "Checked everything.");
    assert.ok(checked, "the nudge made it do the work");
    assert.equal(asked, 3, "asked at each attempt to stop");
    const msgs = s.bodies[1].messages as { role: string; content: unknown }[];
    assert.equal(msgs[msgs.length - 1].content, "NOT FINISHED YET: call check.");
  } finally { s.restore(); }
});

test("agent: nudges stop after maxNudges, so a stubborn model cannot loop for ever", async () => {
  useAnthropic();
  const s = stubFetch(() => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Done." }] }));
  try {
    const r = await runAgent({ system: "s", task: "t", tools: [], beforeFinish: async () => "keep going", maxNudges: 2 });
    assert.equal(r.stopped, "done");
    assert.equal(s.bodies.length, 3);
  } finally { s.restore(); }
});
