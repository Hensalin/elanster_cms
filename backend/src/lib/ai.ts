/* One place that actually talks to an AI provider — every other file (aisite.ts, inspiration.ts, aiquestions.ts) asks
   this for plain text back and never touches a provider's wire format directly. Three providers are supported (the third is any OpenAI-style endpoint, which covers the free OpenRouter, Groq and Cerebras):
   Anthropic (ANTHROPIC_API_KEY, the stronger model for design, planning and page writing) and Gemini (GEMINI_API_KEY,
   Google AI Studio has a free tier). If both keys are set, Anthropic is used first and Gemini is the fallback when
   Anthropic is busy or out of quota; set AI_PROVIDER=gemini to force Gemini instead. Small jobs can ask for a cheaper
   model with `tier: "small"` (ANTHROPIC_SMALL_MODEL / GEMINI_SMALL_MODEL). */

export type AIImage = { type: "image/png" | "image/jpeg" | "image/webp"; b64: string };
/** `images` (user messages only) lets the model SEE pictures, such as a reference website's cover picture. */
export type AIMessage = { role: "user" | "assistant"; content: string; images?: AIImage[] };
export type AIResult = { text: string; truncated: boolean };
export type AITier = "main" | "small";

export type Prov = "gemini" | "anthropic" | "compat";
const has: Record<Prov, () => boolean> = { anthropic: () => !!process.env.ANTHROPIC_API_KEY, gemini: () => !!process.env.GEMINI_API_KEY, compat: () => !!(process.env.OPENAI_COMPAT_API_KEY && process.env.OPENAI_COMPAT_BASE_URL && process.env.OPENAI_COMPAT_MODEL) };
export const hasAiKey = () => has.anthropic() || has.gemini() || has.compat();
/** Providers that have a key, in the order they are tried: the forced one (AI_PROVIDER) first, then Anthropic, Gemini, and the OpenAI-compatible one (OpenRouter, Groq, Cerebras...). */
export const chain = (): Prov[] => {
  const forced = process.env.AI_PROVIDER?.toLowerCase() as Prov | undefined;
  const base: Prov[] = ["anthropic", "gemini", "compat"];
  return [...(forced && base.includes(forced) ? [forced] : []), ...base].filter((p, i, a) => a.indexOf(p) === i && has[p]());
};
export const anthropicModel = (tier: AITier) => tier === "small"
  ? (process.env.ANTHROPIC_SMALL_MODEL || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5")
  : (process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5");
export const geminiModel = (tier: AITier) => tier === "small"
  ? (process.env.GEMINI_SMALL_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash")
  : (process.env.GEMINI_MODEL || "gemini-3.5-flash");

/** Thrown for a status that usually clears up on its own (free-tier rate limits, momentary overload) — askAI retries
    these a couple of times with a short wait before giving up, so a passing spike of demand doesn't surface as a
    failure to the person waiting on it. */
class BusyError extends Error {}

function statusError(status: number, service: string): Error {
  if (status === 401 || status === 403) return new Error(`The ${service} key is wrong, expired, or not allowed`);
  if (status === 404) return new Error(`${service}'s model name is not valid any more (check GEMINI_MODEL/ANTHROPIC_MODEL in the backend settings)`);
  if (status === 429 || status === 503) return new BusyError("The AI service is busy right now. Try again in a minute.");
  if (status === 400) return new Error("The AI service rejected the request (check the model name in the backend settings)");
  return new Error(`The AI service answered ${status}`);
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
  } catch { throw new Error("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) {
    // A used-up quota is not "busy" for long, but the other provider (when configured) can take over now.
    if (res.status === 429) { const body = await res.text().catch(() => ""); if (/quota|exceeded your current/i.test(body)) throw new BusyError("The Gemini free quota is used up for now (it resets daily). Wait, or put a paid GEMINI_API_KEY or an ANTHROPIC_API_KEY in the backend settings."); }
    throw statusError(res.status, "Gemini");
  }
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
  if (j.promptFeedback?.blockReason) throw new Error("Gemini declined to answer this request. Try rephrasing it.");
  const c = j.candidates?.[0];
  const text = (c?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return { text, truncated: c?.finishReason === "MAX_TOKENS" };
}

async function askAnthropic(system: string, messages: AIMessage[], maxTokens: number, timeoutMs: number, key: string, modelName?: string): Promise<AIResult> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      // The system prompt is the same on every request (skills.ts), so it is cached: later requests read it at a fraction of the price.
      body: JSON.stringify({ model: modelName || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: maxTokens, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages: messages.map((m) => (m.images?.length ? { role: m.role, content: [...m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.b64 } })), { type: "text", text: m.content }] } : { role: m.role, content: m.content })) }) });
  } catch { throw new Error("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "Anthropic");
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
  return { text, truncated: j.stop_reason === "max_tokens" };
}

/** Any OpenAI-style chat endpoint: OpenRouter, Groq, Cerebras, Mistral, GitHub Models... (OPENAI_COMPAT_BASE_URL e.g. https://openrouter.ai/api/v1). Pictures are sent only when the model takes them. */
async function askCompat(system: string, messages: AIMessage[], maxTokens: number, timeoutMs: number, tier: AITier): Promise<AIResult> {
  const base = process.env.OPENAI_COMPAT_BASE_URL!.replace(/\/+$/, "");
  const model = tier === "small" ? (process.env.OPENAI_COMPAT_SMALL_MODEL || process.env.OPENAI_COMPAT_MODEL!) : process.env.OPENAI_COMPAT_MODEL!;
  const msgs = [{ role: "system", content: system }, ...messages.map((m) => (m.images?.length ? { role: m.role, content: [...m.images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.type};base64,${i.b64}` } })), { type: "text", text: m.content }] } : { role: m.role, content: m.content }))];
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
      headers: { authorization: `Bearer ${process.env.OPENAI_COMPAT_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: msgs }) });
  } catch { throw new Error("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "The free AI provider");
  const j = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
  const c = j.choices?.[0];
  return { text: c?.message?.content ?? "", truncated: c?.finish_reason === "length" };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BACKOFF_MS = [4000, 10000]; // two retries: wait 4s, then 10s, before giving up

/** Sends one conversation to whichever AI is configured and returns its reply as plain text. Every caller stays
    provider-agnostic: parsing the reply (as files, as JSON, …) is the caller's own job, unchanged either way.
    A "busy" response (free-tier rate limit, momentary overload — the dominant failure mode on Gemini's free tier
    in practice) is retried a couple of times with a short wait, so a passing spike of demand doesn't surface as a
    failure to whoever is waiting on it. */
export async function askAI(opts: { system: string; messages: AIMessage[]; maxTokens: number; timeoutMs?: number; tier?: AITier }): Promise<AIResult> {
  const order = chain();
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const tier: AITier = opts.tier ?? "main";
  if (!order.length) throw new Error("The AI is not connected yet. Add GEMINI_API_KEY (free), OPENAI_COMPAT_* (OpenRouter, Groq, Cerebras: free) or ANTHROPIC_API_KEY to the backend settings.");
  const call = (which: Prov) => which === "gemini"
    ? askGemini(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.GEMINI_API_KEY!, geminiModel(tier))
    : which === "compat" ? askCompat(opts.system, opts.messages, opts.maxTokens, timeoutMs, tier)
    : askAnthropic(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.ANTHROPIC_API_KEY!, anthropicModel(tier));
  let first: unknown;
  for (let attempt = 0; ; attempt++) {
    try { return await call(order[0]); }
    catch (e) {
      first = e;
      if (!(e instanceof BusyError) || attempt >= BACKOFF_MS.length) break;
      await sleep(BACKOFF_MS[attempt]);
    }
  }
  // The first provider is busy or out of quota: the next ones with a key take over, so a quota or an outage does not stop the job.
  for (const p of order.slice(1)) { try { return await call(p); } catch { /* the first error is the one to report */ } }
  if (first instanceof BusyError && order[0] === "gemini") {
    try { return await askGemini(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.GEMINI_API_KEY!, process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash"); } catch { /* the first error is the one to report */ }
  }
  throw first;
}
