/* One place that actually talks to an AI provider — every other file (aisite.ts, inspiration.ts, aiquestions.ts) asks
   this for plain text back and never touches a provider's wire format directly. Three providers are supported (the third is any OpenAI-style endpoint, which covers the free OpenRouter, Groq and Cerebras):
   Anthropic (ANTHROPIC_API_KEY, the stronger model for design, planning and page writing) and Gemini (GEMINI_API_KEY,
   Google AI Studio has a free tier). If both keys are set, Anthropic is used first and Gemini is the fallback when
   Anthropic is busy or out of quota; set AI_PROVIDER=gemini to force Gemini instead. Small jobs can ask for a cheaper
   model with `tier: "small"` (ANTHROPIC_SMALL_MODEL / GEMINI_SMALL_MODEL). */

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type AIImage = { type: "image/png" | "image/jpeg" | "image/webp"; b64: string };
/** `images` (user messages only) lets the model SEE pictures, such as a reference website's cover picture. */
export type AIMessage = { role: "user" | "assistant"; content: string; images?: AIImage[] };
/** `usage` is what the provider reported: input and output tokens, and how many input tokens were read from its prompt cache (0 when it reports none). */
export type AIUsage = { input: number; output: number; cached: number };
export type AIResult = { text: string; truncated: boolean; usage?: AIUsage };
/** "strong" is for the stages that plan and design (set ANTHROPIC_STRONG_MODEL, for example claude-opus-5-5, or GEMINI_STRONG_MODEL); without it the main model is used. */
export type AITier = "main" | "small" | "strong";

export type Prov = "gemini" | "anthropic" | "compat" | "queue";
const has: Record<Prov, () => boolean> = { anthropic: () => !!process.env.ANTHROPIC_API_KEY, gemini: () => !!process.env.GEMINI_API_KEY, compat: () => !!(process.env.OPENAI_COMPAT_API_KEY && process.env.OPENAI_COMPAT_BASE_URL && process.env.OPENAI_COMPAT_MODEL), queue: () => process.env.AI_PROVIDER?.toLowerCase() === "queue" };
export const hasAiKey = () => has.anthropic() || has.gemini() || has.compat() || has.queue();
/** Providers that have a key, in the order they are tried: the forced one (AI_PROVIDER) first, then Anthropic, Gemini, and the OpenAI-compatible one (OpenRouter, Groq, Cerebras...). */
export const chain = (): Prov[] => {
  const forced = process.env.AI_PROVIDER?.toLowerCase() as Prov | undefined;
  if (forced === "queue") return ["queue"];   // a person answers the requests: no other provider is tried, so nothing is spent by accident
  const base: Prov[] = ["anthropic", "gemini", "compat"];
  return [...(forced && base.includes(forced) ? [forced] : []), ...base].filter((p, i, a) => a.indexOf(p) === i && has[p]());
};
export const anthropicModel = (tier: AITier) => tier === "small"
  ? (process.env.ANTHROPIC_SMALL_MODEL || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5")
  : tier === "strong" ? (process.env.ANTHROPIC_STRONG_MODEL || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5")
  : (process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5");
export const geminiModel = (tier: AITier) => tier === "small"
  ? (process.env.GEMINI_SMALL_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash")
  : tier === "strong" ? (process.env.GEMINI_STRONG_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash")
  : (process.env.GEMINI_MODEL || "gemini-3.5-flash");

/** Thrown for a status that usually clears up on its own (free-tier rate limits, momentary overload) — askAI retries
    these a couple of times with a short wait before giving up, so a passing spike of demand doesn't surface as a
    failure to the person waiting on it. */
class BusyError extends Error {}
/** The provider cannot be used as configured (bad key, model gone): another provider may work, retrying this one will not. */
class ProviderError extends Error {}
/** The request itself is wrong or refused: no other provider will fix it, so it is not passed on. */
class RequestError extends Error {}

/** What the provider said, short, so a refused request can be diagnosed instead of guessed at. */
const detail = (body: string) => { try { const j = JSON.parse(body) as { error?: { message?: string } | string; message?: string }; const m = typeof j.error === "string" ? j.error : j.error?.message ?? j.message; if (m) return String(m).replace(/\s+/g, " ").slice(0, 220); } catch { /* not JSON */ } return body.replace(/\s+/g, " ").slice(0, 160); };

function statusError(status: number, service: string, body = ""): Error {
  const why = detail(body); const sfx = why ? `: ${why}` : "";
  if (status === 401 || status === 403) return new ProviderError(`The ${service} key is wrong, expired, or not allowed${sfx}`);
  if (status === 404) return new ProviderError(`${service}'s model name is not valid any more (check GEMINI_MODEL/ANTHROPIC_MODEL in the backend settings)${sfx}`);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504 || status === 529) return new BusyError("The AI service is busy right now. Try again in a minute.");
  if (status === 400) return new RequestError(`The AI service rejected the request${sfx} (if this keeps happening, check the model name in the backend settings)`);
  return new RequestError(`The AI service answered ${status}${sfx}`);
}

async function askGemini(system: string, messages: AIMessage[], maxTokens: number, timeoutMs: number, key: string, modelName?: string): Promise<AIResult> {
  // gemini-2.0-flash was retired. gemini-3.8-flash is Google's newest and was returning 503 (overloaded) when checked
  // live 2026-11-24; gemini-3.5-flash answered a real test call successfully at the same time, so that's the default.
  const model = modelName || process.env.GEMINI_MODEL || "gemini-3.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const contents = messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [...(m.images ?? []).map((i) => ({ inlineData: { mimeType: i.type, data: i.b64 } })), { text: m.content }] }));
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: maxTokens, temperature: 1 } }) });
  } catch { throw new BusyError("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) {
    // A used-up quota is not "busy" for long, but the other provider (when configured) can take over now.
    const body = await res.text().catch(() => "");
    if (res.status === 429) { if (/quota|exceeded your current/i.test(body)) throw new BusyError("The Gemini free quota is used up for now (it resets daily). Wait, or put a paid GEMINI_API_KEY or an ANTHROPIC_API_KEY in the backend settings."); }
    throw statusError(res.status, "Gemini", body);
  }
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string }; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number } };
  if (j.promptFeedback?.blockReason) throw new RequestError("Gemini declined to answer this request. Try rephrasing it.");
  const c = j.candidates?.[0];
  const text = (c?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return { text, truncated: c?.finishReason === "MAX_TOKENS", usage: { input: j.usageMetadata?.promptTokenCount ?? 0, output: j.usageMetadata?.candidatesTokenCount ?? 0, cached: j.usageMetadata?.cachedContentTokenCount ?? 0 } };
}

async function askAnthropic(system: string, messages: AIMessage[], maxTokens: number, timeoutMs: number, key: string, modelName?: string, think = false): Promise<AIResult> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      // The system prompt is the same on every request (skills.ts), so it is cached: later requests read it at a fraction of the price.
      body: JSON.stringify({ model: modelName || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: think ? maxTokens + 8000 : maxTokens, ...(think ? { thinking: { type: "adaptive" } } : {}), system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages: messages.map((m) => (m.images?.length ? { role: m.role, content: [...m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.b64 } })), { type: "text", text: m.content }] } : { role: m.role, content: m.content })) }) });
  } catch { throw new BusyError("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "Anthropic", await res.text().catch(() => ""));
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number } };
  const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
  return { text, truncated: j.stop_reason === "max_tokens", usage: { input: (j.usage?.input_tokens ?? 0) + (j.usage?.cache_read_input_tokens ?? 0), output: j.usage?.output_tokens ?? 0, cached: j.usage?.cache_read_input_tokens ?? 0 } };
}

/** Any OpenAI-style chat endpoint: OpenRouter, Groq, Cerebras, Mistral, GitHub Models... (OPENAI_COMPAT_BASE_URL e.g. https://openrouter.ai/api/v1). Pictures are sent only when the model takes them. */
async function askCompat(system: string, messages: AIMessage[], maxTokens: number, timeoutMs: number, tier: AITier): Promise<AIResult> {
  const base = process.env.OPENAI_COMPAT_BASE_URL!.replace(/\/+$/, "");
  const model = tier === "small" ? (process.env.OPENAI_COMPAT_SMALL_MODEL || process.env.OPENAI_COMPAT_MODEL!) : tier === "strong" ? (process.env.OPENAI_COMPAT_STRONG_MODEL || process.env.OPENAI_COMPAT_MODEL!) : process.env.OPENAI_COMPAT_MODEL!;
  const msgs = [{ role: "system", content: system }, ...messages.map((m) => (m.images?.length ? { role: m.role, content: [...m.images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.type};base64,${i.b64}` } })), { type: "text", text: m.content }] } : { role: m.role, content: m.content }))];
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
      headers: { authorization: `Bearer ${process.env.OPENAI_COMPAT_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: msgs }) });
  } catch { throw new BusyError("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "The free AI provider", await res.text().catch(() => ""));
  const j = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } };
  const c = j.choices?.[0];
  return { text: c?.message?.content ?? "", truncated: c?.finish_reason === "length", usage: { input: j.usage?.prompt_tokens ?? 0, output: j.usage?.completion_tokens ?? 0, cached: j.usage?.prompt_tokens_details?.cached_tokens ?? 0 } };
}

/** The "queue" provider: instead of calling a model, each request is written as files into a folder (AI_QUEUE_DIR, default backend/.ai-queue) and the CMS waits until an answer file appears. A person, or an assistant
    working in the project, reads the request and writes the answer: the CMS then behaves exactly as it does with a real API. Use it when there is no API key yet. Pictures are saved as files so they can be looked at. */
export const queueDir = () => process.env.AI_QUEUE_DIR || join(process.cwd(), ".ai-queue");
const stageOf = (system: string, text: string) => text.includes("Write the SHARED foundation") ? "foundation" : text.includes("Write ONE page of the website") ? `page ${/THIS PAGE: ([\w.-]+\.html)/.exec(text)?.[1] ?? "?"}` : text.includes("The site below was checked") ? "fix pass" : system.includes("design director of a small studio") ? "plan" : "other";
async function askQueue(system: string, messages: AIMessage[], maxTokens: number, tier: AITier, think: boolean): Promise<AIResult> {
  const dir = queueDir(); await mkdir(dir, { recursive: true });
  const id = `${Date.now()}-${randomUUID().slice(0, 6)}`;
  const sysHash = createHash("sha1").update(system).digest("hex").slice(0, 10); const sysFile = `system-${sysHash}.txt`;
  await stat(join(dir, sysFile)).catch(() => writeFile(join(dir, sysFile), system));
  const out: { role: string; content: string; images: string[] }[] = []; let n = 0;
  for (const m of messages) {
    const images: string[] = [];
    for (const im of m.images ?? []) { const name = `${id}.img${n++}.${im.type === "image/png" ? "png" : im.type === "image/webp" ? "webp" : "jpg"}`; await writeFile(join(dir, name), Buffer.from(im.b64, "base64")); images.push(name); }
    out.push({ role: m.role, content: m.content, images });
  }
  const last = out[out.length - 1]?.content ?? "";
  const req = { id, createdAt: new Date().toISOString(), stage: stageOf(system, last), tier, think, maxTokens, systemFile: sysFile, messages: out };
  await writeFile(join(dir, `${id}.request.tmp`), JSON.stringify(req, null, 1)); await rename(join(dir, `${id}.request.tmp`), join(dir, `${id}.request.json`));   // appears all at once
  const answer = join(dir, `${id}.response.txt`); const until = Date.now() + (Number(process.env.AI_QUEUE_TIMEOUT_MIN) || 45) * 60_000;
  while (Date.now() < until) {
    if (await stat(answer).then(() => true, () => false)) {
      await new Promise((r) => setTimeout(r, 150));   // let the writer finish
      const text = await readFile(answer, "utf8");
      for (const name of [`${id}.request.json`, `${id}.response.txt`, ...out.flatMap((m) => m.images)]) await rm(join(dir, name), { force: true });
      return { text, truncated: false, usage: { input: 0, output: 0, cached: 0 } };
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  await rm(join(dir, `${id}.request.json`), { force: true });
  throw new RequestError(`No answer was written to the AI queue within ${Number(process.env.AI_QUEUE_TIMEOUT_MIN) || 45} minutes (request ${id}).`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BACKOFF_MS = [4000, 10000]; // two retries: wait 4s, then 10s, before giving up

/** Sends one conversation to whichever AI is configured and returns its reply as plain text. Every caller stays
    provider-agnostic: parsing the reply (as files, as JSON, …) is the caller's own job, unchanged either way.
    A "busy" response (free-tier rate limit, momentary overload — the dominant failure mode on Gemini's free tier
    in practice) is retried a couple of times with a short wait, so a passing spike of demand doesn't surface as a
    failure to whoever is waiting on it. */
/** `think` asks the model to reason before it answers (Claude adaptive thinking). Use it for the stages that plan and design; it is off for small jobs, and AI_THINKING=0 turns it off everywhere. Gemini models reason on their own. */
export async function askAI(opts: { system: string; messages: AIMessage[]; maxTokens: number; timeoutMs?: number; tier?: AITier; think?: boolean }): Promise<AIResult> {
  const order = chain();
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const tier: AITier = opts.tier ?? "main";
  if (!order.length) throw new Error("The AI is not connected yet. Add GEMINI_API_KEY (free), OPENAI_COMPAT_* (OpenRouter, Groq, Cerebras: free) or ANTHROPIC_API_KEY to the backend settings.");
  const call = (which: Prov) => which === "gemini"
    ? askGemini(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.GEMINI_API_KEY!, geminiModel(tier))
    : which === "queue" ? askQueue(opts.system, opts.messages, opts.maxTokens, tier, !!opts.think)
    : which === "compat" ? askCompat(opts.system, opts.messages, opts.maxTokens, timeoutMs, tier)
    : askAnthropic(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.ANTHROPIC_API_KEY!, anthropicModel(tier), !!opts.think && process.env.AI_THINKING !== "0");
  // A reply must hold text before it goes to the next stage; an empty one is treated like a temporary failure.
  const valid = async (p: Prov): Promise<AIResult> => { const r = await call(p); if (!r.text.trim()) throw new BusyError("The AI service returned an empty answer. Try again."); return r; };
  let first: unknown;
  for (let attempt = 0; ; attempt++) {
    try { return await valid(order[0]); }
    catch (e) {
      first = e;
      if (e instanceof BusyError && attempt < BACKOFF_MS.length) { await sleep(BACKOFF_MS[attempt]); continue; }
      break;
    }
  }
  // A wrong or refused request fails the same way everywhere, so no other provider is tried for it.
  if (first instanceof RequestError) throw first;
  // Busy, out of quota, unreachable or unusable as configured: the next providers with a key take over, so one outage does not stop the job.
  for (const p of order.slice(1)) {
    try { const r = await valid(p); console.warn(`[ai] ${order[0]} failed (${(first as Error).message}); ${p} answered instead`); return r; }
    catch (e) { if (e instanceof RequestError) throw e; }
  }
  if (first instanceof BusyError && order[0] === "gemini") {
    try { return await askGemini(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.GEMINI_API_KEY!, process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash"); } catch { /* the first error is the one to report */ }
  }
  throw first;
}
