import { test } from "node:test";
import assert from "node:assert/strict";
import { askAI } from "../src/lib/ai";

function capture() {
  const real = globalThis.fetch; const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => { bodies.push(JSON.parse(init.body)); return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "..." }, { type: "text", text: "done" }] }), { status: 200 }); }) as typeof fetch;
  return { bodies, restore: () => { globalThis.fetch = real; } };
}
const only = () => { process.env.ANTHROPIC_API_KEY = "t"; delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_COMPAT_API_KEY; delete process.env.AI_PROVIDER; };

test("thinking and the strong model are used for the stages that ask for them, and only those", async () => {
  only(); process.env.ANTHROPIC_MODEL = "main-model"; process.env.ANTHROPIC_STRONG_MODEL = "strong-model"; delete process.env.AI_THINKING;
  const c = capture();
  try {
    const strong = await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 1000, tier: "strong", think: true });
    assert.equal(strong.text, "done", "thinking blocks are not part of the answer");
    assert.equal(c.bodies[0].model, "strong-model");
    assert.deepEqual(c.bodies[0].thinking, { type: "adaptive" });
    assert.equal(c.bodies[0].max_tokens, 9000, "room is added for the thinking");
    await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 1000 });
    assert.equal(c.bodies[1].model, "main-model");
    assert.equal(c.bodies[1].thinking, undefined);
    assert.equal(c.bodies[1].max_tokens, 1000);
    process.env.AI_THINKING = "0";
    await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 1000, tier: "strong", think: true });
    assert.equal(c.bodies[2].thinking, undefined, "AI_THINKING=0 turns it off");
    delete process.env.ANTHROPIC_STRONG_MODEL;
    await askAI({ system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 1000, tier: "strong" });
    assert.equal(c.bodies[3].model, "main-model", "without a strong model the main one is used");
  } finally { c.restore(); delete process.env.ANTHROPIC_MODEL; delete process.env.AI_THINKING; }
});

test("several pictures are sent with the message", async () => {
  only();
  const c = capture();
  try {
    await askAI({ system: "s", messages: [{ role: "user", content: "look", images: [{ type: "image/png", b64: "AAAA" }, { type: "image/jpeg", b64: "BBBB" }, { type: "image/webp", b64: "CCCC" }] }], maxTokens: 100 });
    const content = (c.bodies[0].messages as { content: { type: string }[] }[])[0].content;
    assert.equal(content.filter((x) => x.type === "image").length, 3);
    assert.equal(content[content.length - 1].type, "text");
  } finally { c.restore(); }
});
