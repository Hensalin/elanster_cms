import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefSchema } from "../src/lib/aibrief";
import { buildClaudePrompt } from "../src/lib/claudeprompt";
import { claudeBuild } from "../src/lib/claudebuild";
import { parseQueueAnswer } from "../src/lib/agent";
import type { Ref } from "../src/lib/framerrefs";

const brief = briefSchema.parse({ name: "FlowDesk", kind: "SaaS project management tool", about: "FlowDesk is a project management tool for small teams. It brings tasks, timelines and team workload into one workspace.", services: "Task lists with subtasks\nTimeline planning\nTeam workload view", color: "#0f766e", pages: ["Home", "Pricing", "Contact"], email: "hello@flowdesk.test", tone: "Elegant", mode: "Dark" });
const ref = { source: "framer", slug: "accrue", name: "Accrue", creator: null, categories: [], categoryLabels: [], url: "http://127.0.0.1:9/listing", preview: "https://accrue.framer.ai/", description: "", tags: [], status: "", image: null } as unknown as Ref;

test("the big prompt is made from the form: the client's theme, pages, product screen and content, no template wording", () => {
  const long = "Our own words. ".repeat(900);   // longer than the 8,000-character limit of the other builds
  const p = buildClaudePrompt({ ref, brief, existing: long, clientSite: "https://flowdesk.test", hasLogo: false, ownImages: [] });
  assert.match(p, /^TASK: Build a complete website for FlowDesk in the design and animation style of the reference Accrue/);
  assert.match(p, /https:\/\/accrue\.framer\.ai\//);
  assert.match(p, /Brand colour #0f766e is the main accent/);
  assert.match(p, /Dark mode/);
  assert.match(p, /headings ui-serif/, "the tone picks the client's fonts");
  assert.match(p, /index\.html, pricing\.html, contact\.html/);
  assert.match(p, /PRODUCT SCREEN \(dashboard\) IN CODE/);
  assert.match(p, /Task lists with subtasks/);
  assert.match(p, /read_client_page on https:\/\/flowdesk\.test/);
  assert.match(p, /look_at_reference/);
  assert.ok(p.includes(long.trim().slice(0, 12_000)), "the client's own content is not cut at 8,000 characters");
  assert.doesNotMatch(p, /church|pastor|sermon|congregation/i);
});

test("a reference section without matching client content keeps its design and gets other real content, not deleted", () => {
  const p = buildClaudePrompt({ ref, brief, hasLogo: false, ownImages: [] });
  assert.match(p, /KEEP EVERY REFERENCE SECTION AND ITS DESIGN/);
  assert.match(p, /SWAP THE CONTENT, NOT THE DESIGN/);
  assert.match(p, /testimonial cards -> the client's features/);
  assert.match(p, /never "What our customers say" over features/, "the new heading must say what the section really holds");
  assert.match(p, /not filled with invented quotes, logos or numbers/, "swapping never means inventing");
  assert.doesNotMatch(p, /A section with no real content is left out/);
  assert.doesNotMatch(p, /Leave out a reference section the client has no content for/);
  assert.match(p, /each section whose content was swapped/, "the report lists every swap");
});

test("a queue answer can call tools in a JSON line and write whole files as blocks", () => {
  const order = parseQueueAnswer(`{"calls":[{"name":"look_at_reference","args":{"width":1440}},{"name":"look_at_reference","args":{"width":390}}]}`);
  assert.deepEqual(order.calls.map((c) => c.args.width), [1440, 390], "calls run in the order they were asked");
  const a = parseQueueAnswer(`Planning first.\n{"calls":[{"name":"look_at_reference","args":{"scroll":0.5}}]}\n=== FILE: index.html ===\n<!doctype html><p>{"calls":"not a call"}</p>\n=== FILE: css/style.css ===\nbody{margin:0}\n`);
  assert.deepEqual(a.calls.map((c) => c.name), ["write_file", "write_file", "look_at_reference"], "files are written first, then the tools run");
  assert.equal(a.calls[2].args.scroll, 0.5);
  assert.equal(a.calls[0].args.path, "index.html"); assert.match(String(a.calls[0].args.content), /not a call/);
  assert.equal(a.calls[1].args.content, "body{margin:0}");
  assert.equal(a.rest, "Planning first.");
  assert.deepEqual(parseQueueAnswer("All done: five sections built.").calls, []);
});

test("build like Claude: the agent studies, writes, checks and finishes; repairs run after it (queue test mode, the test plays the AI)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "claude-mode-")); const keep = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "queue", AI_QUEUE_DIR: dir, CLAUDE_MODE_STEPS: "8" });
  const noRef = { ...ref, preview: undefined } as unknown as Ref;   // no live reference: nothing is opened on the network
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FlowDesk</title><link rel="stylesheet" href="css/kit.css"><link rel="stylesheet" href="css/style.css"></head><body><header><nav><a href="index.html">FlowDesk</a></nav></header><main><h1 data-reveal="rise">One workspace for tasks, timelines and team workload</h1><p>FlowDesk is a project management tool for small teams.</p></main><footer><a href="mailto:hello@flowdesk.test">hello@flowdesk.test</a></footer><script src="js/kit.js"></script></body></html>`;
  const answers = [
    `Studying first.\n{"calls":[{"name":"look_at_reference","args":{}},{"name":"add_motion_kit","args":{"modules":["reveal"]}}]}`,
    // the stylesheet comes BEFORE the page: each write is checked on its own rules, not as a finished site
    `=== FILE: css/style.css ===\n:root{--brand:#0f766e}body{margin:0;font-family:Georgia,serif;background:#0b0d14;color:#eef0f6}a{color:#0f766e}\n=== FILE: index.html ===\n${page}\n`,
    `{"calls":[{"name":"run_checks","args":{}}]}`,
    "Built the home page with a word reveal; pricing and contact are left for the next round.",
  ];
  const seen: { system: string; first: string; last: string }[] = []; let files = 0;
  const answerer = (async () => {
    for (let i = 0; i < answers.length; i++) {
      let name = ""; for (let t = 0; t < 400 && !name; t++) { name = readdirSync(dir).find((n) => n.endsWith(".request.json")) ?? ""; if (!name) await new Promise((r) => setTimeout(r, 50)); }
      if (!name) throw new Error(`no request ${i + 1}`);
      const req = JSON.parse(readFileSync(join(dir, name), "utf8"));
      seen.push({ system: readFileSync(join(dir, req.systemFile), "utf8"), first: req.messages[0].content, last: req.messages[req.messages.length - 1].content });
      writeFileSync(join(dir, `${req.id}.response.txt`), answers[i]);
      for (let t = 0; t < 200 && readdirSync(dir).includes(name); t++) await new Promise((r) => setTimeout(r, 25));
    }
  })();
  try {
    const r = await claudeBuild(noRef, brief, { onFiles: () => { files++; } });
    await answerer;
    assert.equal(r.steps, 4); assert.equal(r.stopped, "done");
    assert.match(r.summary, /word reveal/);
    assert.ok(r.files.some((f) => f.path === "index.html") && r.files.some((f) => f.path === "js/kit.js"), "the page and the kit it uses are in the site");
    assert.ok(files >= 2, "the draft was told about the new files while the agent worked");
    assert.match(r.notes[0], /Built by one AI agent in 4 step\(s\): 2 file write\(s\), 1 look\(s\) in the browser, 1 check run\(s\)/);
    assert.match(seen[0].system, /HOW TO USE THE TOOLS IN THIS TEST MODE/); assert.match(seen[0].system, /look_at_site/);
    assert.match(seen[0].first, /^TASK: Build a complete website for FlowDesk/);
    assert.match(seen[1].last, /no live website address/, "the tool says plainly that the reference could not be opened");
    assert.match(seen[1].last, /data-reveal/, "the kit's instructions come back to the agent");
    assert.match(seen[3].last, /\[run_checks\]/);
    assert.match(seen[2].last, /Saved css\/style\.css/); assert.match(seen[2].last, /Saved index\.html/);
    assert.ok(r.files.some((f) => f.path === "css/style.css"));
  } finally {
    for (const k of ["AI_PROVIDER", "AI_QUEUE_DIR", "CLAUDE_MODE_STEPS"]) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; }
    rmSync(dir, { recursive: true, force: true });
  }
});
