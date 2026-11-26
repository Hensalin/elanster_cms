import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askAI, chain, hasAiKey } from "../src/lib/ai";

test("queue provider: the request is written as files, an answer file completes the call, nothing goes to the network", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ai-queue-"));
  const keep = { ...process.env };
  process.env.AI_PROVIDER = "queue"; process.env.AI_QUEUE_DIR = dir; process.env.ANTHROPIC_API_KEY = "must-not-be-used"; process.env.GEMINI_API_KEY = "must-not-be-used";
  const real = globalThis.fetch; globalThis.fetch = (() => { throw new Error("the queue provider must not use the network"); }) as typeof fetch;
  try {
    assert.deepEqual(chain(), ["queue"], "only the queue is used, even when other keys exist"); assert.equal(hasAiKey(), true);
    const p = askAI({ system: "You are the design director of a small studio.", messages: [{ role: "user", content: "Plan it.", images: [{ type: "image/png", b64: "iVBORw0KGgo=" }] }], maxTokens: 100, tier: "strong", think: true });
    let name = ""; for (let i = 0; i < 100 && !name; i++) { name = readdirSync(dir).find((n) => n.endsWith(".request.json")) ?? ""; if (!name) await new Promise((r) => setTimeout(r, 50)); }
    assert.ok(name, "a request file appeared");
    const req = JSON.parse(readFileSync(join(dir, name), "utf8"));
    assert.equal(req.stage, "plan"); assert.equal(req.tier, "strong"); assert.equal(req.think, true); assert.equal(req.messages[0].content, "Plan it.");
    assert.equal(req.messages[0].images.length, 1); assert.ok(existsSync(join(dir, req.messages[0].images[0])), "the picture is saved so it can be looked at");
    assert.match(readFileSync(join(dir, req.systemFile), "utf8"), /design director/);
    writeFileSync(join(dir, `${req.id}.response.txt`), '{"design":"ok"}');
    const r = await p;
    assert.equal(r.text, '{"design":"ok"}');
    assert.deepEqual(readdirSync(dir).filter((n) => !n.startsWith("system-")), [], "the request, picture and answer are cleaned up");
  } finally { globalThis.fetch = real; for (const k of ["AI_PROVIDER", "AI_QUEUE_DIR", "ANTHROPIC_API_KEY", "GEMINI_API_KEY"]) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } rmSync(dir, { recursive: true, force: true }); }
});

test("queue provider: the stage of each request is recognised for the person answering", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ai-queue-")); const keep = { ...process.env };
  process.env.AI_PROVIDER = "queue"; process.env.AI_QUEUE_DIR = dir;
  try {
    const stages: Record<string, string> = { "Write the SHARED foundation of the website": "foundation", "Write ONE page of the website. THIS PAGE: pricing.html (Pricing)": "page pricing.html", "The site below was checked.": "fix pass" };
    for (const [text, stage] of Object.entries(stages)) {
      const p = askAI({ system: "s", messages: [{ role: "user", content: text }], maxTokens: 10 }); p.catch(() => {});
      let name = ""; for (let i = 0; i < 100 && !name; i++) { name = readdirSync(dir).find((n) => n.endsWith(".request.json")) ?? ""; if (!name) await new Promise((r) => setTimeout(r, 50)); }
      const req = JSON.parse(readFileSync(join(dir, name), "utf8")); assert.equal(req.stage, stage);
      writeFileSync(join(dir, `${req.id}.response.txt`), "x"); await p;
    }
  } finally { for (const k of ["AI_PROVIDER", "AI_QUEUE_DIR"]) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } rmSync(dir, { recursive: true, force: true }); }
});
