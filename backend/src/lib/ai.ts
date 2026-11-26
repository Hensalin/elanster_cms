/* One place that actually talks to an AI provider — every other file (aisite.ts, inspiration.ts, aiquestions.ts) asks
   this for plain text back and never touches a provider's wire format directly. Two providers are supported:
   Gemini (GEMINI_API_KEY — Google AI Studio has a real free tier) and Anthropic (ANTHROPIC_API_KEY, paid). If both
   keys are set, Gemini is used (it's the free one); set AI_PROVIDER=anthropic to force Anthropic instead. */

export type AIImage = { type: "image/png" | "image/jpeg" | "image/webp"; b64: string };
/** `images` (user messages only) lets the model SEE pictures, such as a reference website's cover picture. */
export type AIMessage = { role: "user" | "assistant"; content: string; images?: AIImage[] };
export type AIResult = { text: string; truncated: boolean };

export const hasAiKey = () => !!(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY);
const provider = (): "gemini" | "anthropic" | null => {
  const forced = process.env.AI_PROVIDER?.toLowerCase();
  if (forced === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (forced === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
};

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
    // A used-up quota is not "busy": waiting a minute will not help, so say so at once instead of retrying for minutes.
    if (res.status === 429) { const body = await res.text().catch(() => ""); if (/quota|exceeded your current/i.test(body)) throw new Error("The Gemini free quota is used up for now (it resets daily). Wait, or put a paid GEMINI_API_KEY or an ANTHROPIC_API_KEY in the backend settings."); }
    throw statusError(res.status, "Gemini");
  }
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
  if (j.promptFeedback?.blockReason) throw new Error("Gemini declined to answer this request. Try rephrasing it.");
  const c = j.candidates?.[0];
  const text = (c?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return { text, truncated: c?.finishReason === "MAX_TOKENS" };
}

async function askAnthropic(system: string, messages: AIMessage[], maxTokens: number, timeoutMs: number, key: string): Promise<AIResult> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      // The system prompt is the same on every request (skills.ts), so it is cached: later requests read it at a fraction of the price.
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: maxTokens, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages: messages.map((m) => (m.images?.length ? { role: m.role, content: [...m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.b64 } })), { type: "text", text: m.content }] } : { role: m.role, content: m.content })) }) });
  } catch { throw new Error("Could not reach the AI service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "Anthropic");
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
  return { text, truncated: j.stop_reason === "max_tokens" };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BACKOFF_MS = [4000, 10000]; // two retries: wait 4s, then 10s, before giving up

/** Sends one conversation to whichever AI is configured and returns its reply as plain text. Every caller stays
    provider-agnostic: parsing the reply (as files, as JSON, …) is the caller's own job, unchanged either way.
    A "busy" response (free-tier rate limit, momentary overload — the dominant failure mode on Gemini's free tier
    in practice) is retried a couple of times with a short wait, so a passing spike of demand doesn't surface as a
    failure to whoever is waiting on it. */
export async function askAI(opts: { system: string; messages: AIMessage[]; maxTokens: number; timeoutMs?: number }): Promise<AIResult> {
  const p = provider();
  const timeoutMs = opts.timeoutMs ?? 120_000;
  if (!p) throw new Error("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.");
  const call = () => p === "gemini" ? askGemini(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.GEMINI_API_KEY!)
    : askAnthropic(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.ANTHROPIC_API_KEY!);
  for (let attempt = 0; ; attempt++) {
    try { return await call(); }
    catch (e) {
      if (!(e instanceof BusyError) || attempt >= BACKOFF_MS.length) {
        // The main model stays overloaded: try a second Gemini model once (GEMINI_FALLBACK_MODEL) before giving up, so a busy hour does not stop a long job.
        if (e instanceof BusyError && p === "gemini") { try { return await askGemini(opts.system, opts.messages, opts.maxTokens, timeoutMs, process.env.GEMINI_API_KEY!, process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash"); } catch { /* the first error is the one to report */ } }
        throw e;
      }
      await sleep(BACKOFF_MS[attempt]);
    }
  }
}
