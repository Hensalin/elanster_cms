import { anthropicModel, chain, geminiModel, type AIImage } from "./ai";

/* A small tool-using agent loop. The model is given tools, asks for one or more, sees what each returned (text and pictures), and keeps going until it answers
   without asking for a tool or the step limit is reached. This is what lets the CMS work the way a person does: build, look at the result, find what is wrong,
   fix it, look again. Anthropic and Gemini are supported (both have native tool calls); a free OpenAI-style model is skipped because tool support varies. */

export type ToolResult = { text: string; images?: AIImage[] };
export type Tool = { name: string; description: string; parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] }; run: (args: Record<string, unknown>) => Promise<ToolResult> };
export type AgentOptions = { system: string; task: string; images?: AIImage[]; tools: Tool[]; maxSteps?: number; maxTokens?: number; deadlineMs?: number; onStep?: (s: string) => void };
export type AgentResult = { text: string; steps: number; calls: { name: string; args: Record<string, unknown> }[]; stopped: "done" | "steps" | "time" | "error"; error?: string };

export const agentProvider = (): "anthropic" | "gemini" | "compat" | null => {
  const c = chain();
  // an OpenAI-style provider joins only when it is the one the person chose (AI_PROVIDER=compat) or the only one: tool support varies between free models
  const chosen = process.env.AI_PROVIDER?.toLowerCase() === "compat" || process.env.AGENT_PROVIDER === "compat";
  if (chosen && c.includes("compat")) return "compat";
  return c.find((p): p is "anthropic" | "gemini" => p === "anthropic" || p === "gemini") ?? (c.includes("compat") ? "compat" : null);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(url: string, headers: Record<string, string>, body: unknown, service: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try { res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(180_000), headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) }); }
    catch { throw new Error("Could not reach the AI service (or it took too long)."); }
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status === 503 || res.status === 529) && attempt < 3) { await sleep(5000 * (attempt + 1)); continue; }
    const t = await res.text().catch(() => "");
    if (res.status === 429) throw new Error(`${service} is out of quota or busy right now.`);
    throw new Error(`${service} answered ${res.status}${t ? `: ${t.slice(0, 160)}` : ""}`);
  }
}

type Json = Record<string, unknown>;

/** Only the newest tool result keeps its pictures; older ones would only grow the cost of every later step. */
function dropOldImagesAnthropic(messages: Json[]) {
  let seenLatest = false;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]; if (m.role !== "user" || !Array.isArray(m.content)) continue;
    const blocks = m.content as Json[]; if (!blocks.some((b) => b.type === "tool_result")) continue;
    if (!seenLatest) { seenLatest = true; continue; }
    for (const b of blocks) if (b.type === "tool_result" && Array.isArray(b.content)) b.content = (b.content as Json[]).map((c) => (c.type === "image" ? { type: "text", text: "(an earlier picture was removed)" } : c));
  }
}
function dropOldImagesGemini(contents: Json[]) {
  let seenLatest = false;
  for (let i = contents.length - 1; i >= 0; i--) {
    const m = contents[i]; if (m.role !== "user" || !Array.isArray(m.parts)) continue;
    const parts = m.parts as Json[]; if (!parts.some((p) => p.functionResponse)) continue;
    if (!seenLatest) { seenLatest = true; continue; }
    m.parts = parts.map((p) => (p.inlineData ? { text: "(an earlier picture was removed)" } : p));
  }
}

export async function runAgent(o: AgentOptions): Promise<AgentResult> {
  const prov = agentProvider();
  if (!prov) throw new Error("The agent needs ANTHROPIC_API_KEY or GEMINI_API_KEY (a free OpenAI-style key cannot be used for tool calls).");
  const maxSteps = o.maxSteps ?? 14, maxTokens = o.maxTokens ?? 16000, until = Date.now() + (o.deadlineMs ?? 8 * 60_000);
  const byName = new Map(o.tools.map((t) => [t.name, t])); const calls: AgentResult["calls"] = [];
  const run = async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
    calls.push({ name, args }); const t = byName.get(name);
    if (!t) return { text: `There is no tool called ${name}. Tools: ${[...byName.keys()].join(", ")}.` };
    try { return await t.run(args ?? {}); } catch (e) { return { text: `The tool failed: ${e instanceof Error ? e.message : "error"}` }; }
  };
  const stop = (stopped: AgentResult["stopped"], text: string, steps: number, error?: string): AgentResult => ({ text, steps, calls, stopped, error });

  if (prov === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY!; const model = anthropicModel("main");
    const messages: Json[] = [{ role: "user", content: [...(o.images ?? []).map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.b64 } })), { type: "text", text: o.task }] }];
    const tools = o.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
    for (let step = 1; step <= maxSteps; step++) {
      if (Date.now() > until) return stop("time", "", step - 1);
      let j: { content?: Json[]; stop_reason?: string };
      try { j = (await post("https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, { model, max_tokens: maxTokens, system: [{ type: "text", text: o.system, cache_control: { type: "ephemeral" } }], tools, messages }, "Anthropic")) as typeof j; }
      catch (e) { return stop("error", "", step - 1, (e as Error).message); }
      const content = j.content ?? [];
      const uses = content.filter((c) => c.type === "tool_use") as { id: string; name: string; input: Record<string, unknown> }[];
      if (!uses.length || j.stop_reason !== "tool_use") return stop("done", content.filter((c) => c.type === "text").map((c) => String(c.text)).join(""), step);
      messages.push({ role: "assistant", content });
      const results: Json[] = [];
      for (const u of uses) {
        o.onStep?.(`Agent step ${step}: ${u.name}`);
        const r = await run(u.name, u.input);
        results.push({ type: "tool_result", tool_use_id: u.id, content: [{ type: "text", text: r.text || "(done)" }, ...(r.images ?? []).map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.b64 } }))] });
      }
      messages.push({ role: "user", content: results }); dropOldImagesAnthropic(messages);
    }
    return stop("steps", "", maxSteps);
  }

  if (prov === "compat") {
    const base = process.env.OPENAI_COMPAT_BASE_URL!.replace(/\/+$/, ""); const model = process.env.OPENAI_COMPAT_MODEL!;
    const messages: Json[] = [{ role: "system", content: o.system }, { role: "user", content: [...(o.images ?? []).map((i) => ({ type: "image_url", image_url: { url: `data:${i.type};base64,${i.b64}` } })), { type: "text", text: o.task }] }];
    const tools = o.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
    for (let step = 1; step <= maxSteps; step++) {
      if (Date.now() > until) return stop("time", "", step - 1);
      let j: { choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] }; finish_reason?: string }[] };
      try { j = (await post(`${base}/chat/completions`, { authorization: `Bearer ${process.env.OPENAI_COMPAT_API_KEY}` }, { model, max_tokens: maxTokens, messages, tools }, "The AI provider")) as typeof j; }
      catch (e) { return stop("error", "", step - 1, (e as Error).message); }
      const msg = j.choices?.[0]?.message; const tcs = msg?.tool_calls ?? [];
      if (!tcs.length) return stop("done", msg?.content ?? "", step);
      messages.push({ role: "assistant", content: msg?.content ?? null, tool_calls: tcs });
      const pics: Json[] = [];
      for (const tc of tcs) {
        let args: Record<string, unknown> = {}; try { args = JSON.parse(tc.function.arguments || "{}"); } catch { /* the tool will say what is missing */ }
        o.onStep?.(`Agent step ${step}: ${tc.function.name}`);
        const r = await run(tc.function.name, args);
        messages.push({ role: "tool", tool_call_id: tc.id, content: r.text || "(done)" });
        for (const i of r.images ?? []) pics.push({ type: "image_url", image_url: { url: `data:${i.type};base64,${i.b64}` } });
      }
      // OpenAI-style tool messages carry text only, so pictures follow as a user message; older ones are dropped
      for (const m of messages) if (m.role === "user" && m.pictures) m.content = "(an earlier picture was removed)";
      if (pics.length) messages.push({ role: "user", pictures: true, content: [{ type: "text", text: "The picture(s) from the tool result:" }, ...pics] });
    }
    return stop("steps", "", maxSteps);
  }

  const key = process.env.GEMINI_API_KEY!; const model = geminiModel("main");
  const contents: Json[] = [{ role: "user", parts: [...(o.images ?? []).map((i) => ({ inlineData: { mimeType: i.type, data: i.b64 } })), { text: o.task }] }];
  const functionDeclarations = o.tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));
  for (let step = 1; step <= maxSteps; step++) {
    if (Date.now() > until) return stop("time", "", step - 1);
    let j: { candidates?: { content?: { parts?: Json[] }; finishReason?: string }[] };
    try { j = (await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": key }, { systemInstruction: { parts: [{ text: o.system }] }, contents, tools: [{ functionDeclarations }], generationConfig: { maxOutputTokens: maxTokens, temperature: 1 } }, "Gemini")) as typeof j; }
    catch (e) { return stop("error", "", step - 1, (e as Error).message); }
    const parts = j.candidates?.[0]?.content?.parts ?? [];
    const fcs = parts.filter((p) => p.functionCall) as { functionCall: { name: string; args?: Record<string, unknown> } }[];
    if (!fcs.length) return stop("done", parts.map((p) => String(p.text ?? "")).join(""), step);
    contents.push({ role: "model", parts });   // sent back unchanged: Gemini needs its own thought signatures returned with the calls
    const back: Json[] = []; const pics: Json[] = [];
    for (const fc of fcs) {
      o.onStep?.(`Agent step ${step}: ${fc.functionCall.name}`);
      const r = await run(fc.functionCall.name, fc.functionCall.args ?? {});
      back.push({ functionResponse: { name: fc.functionCall.name, response: { result: r.text || "(done)" } } });
      for (const i of r.images ?? []) pics.push({ inlineData: { mimeType: i.type, data: i.b64 } });
    }
    contents.push({ role: "user", parts: [...back, ...pics] }); dropOldImagesGemini(contents);
  }
  return stop("steps", "", maxSteps);
}
