/* AI pictures for drafts. Claude cannot draw pictures, so this talks to an image service instead:
   - OpenAI (OPENAI_API_KEY, model OPENAI_IMAGE_MODEL, default gpt-image-1), or
   - Gemini (GEMINI_API_KEY, model GEMINI_IMAGE_MODEL, default gemini-2.5-flash-image).
   IMAGE_PROVIDER=openai|gemini forces one; otherwise OpenAI is used when its key exists, else Gemini.
   Image models are billed per picture and Gemini's free tier often has no image quota, so every call is rate limited (routes/image-ai). */

export type GenImage = { type: "image/png" | "image/jpeg" | "image/webp"; b64: string };
export const imageProvider = (): "openai" | "gemini" | null => {
  const f = process.env.IMAGE_PROVIDER?.toLowerCase();
  if (f === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (f === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return null;
};
export const hasImageKey = () => imageProvider() !== null;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** One short, specific prompt: the subject, the draft's look (from the reference notes and brand colour), the crop, and what to avoid. */
export function imagePrompt(o: { subject: string; brand?: string; kind?: string; tone?: string; color?: string; style?: string; width?: number; height?: number }): string {
  const shape = o.width && o.height ? (o.width / o.height > 1.25 ? "wide landscape crop" : o.width / o.height < 0.8 ? "tall portrait crop" : "square crop") : "";
  return [
    clip(o.subject.trim(), 300),
    o.brand || o.kind ? `For ${[o.brand, o.kind].filter(Boolean).join(", ")}.` : "",
    o.style ? `Visual style: ${clip(o.style.replace(/\s+/g, " "), 260)}` : "",
    o.tone ? `Mood: ${o.tone.toLowerCase()}.` : "",
    o.color ? `Harmonise with brand colour ${o.color}.` : "",
    shape ? `Composition: ${shape}, subject clearly framed with room at the edges.` : "",
    "Natural, believable, editorial quality. No text, letters, numbers, logos or watermarks. Not a collage.",
  ].filter(Boolean).join(" ");
}

class Busy extends Error {}
function statusError(status: number, who: string, modelEnv: string): Error {
  if (status === 401 || status === 403) return new Error(`The ${who} key is wrong, expired, or has no picture access`);
  if (status === 404) return new Error(`${who}'s picture model name is not valid (check ${modelEnv} in the backend settings)`);
  if (status === 429 || status === 503) return new Busy(`${who} is busy or out of picture credit right now. Try again in a minute.`);
  if (status === 400) return new Error(`${who} refused this picture request (the description may break its rules). Change the description and try again.`);
  return new Error(`${who} answered ${status}`);
}

async function openai(prompt: string, width?: number, height?: number): Promise<GenImage> {
  const ratio = (width || 1) / (height || 1);
  const size = ratio > 1.25 ? "1536x1024" : ratio < 0.8 ? "1024x1536" : "1024x1024";
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(120_000),
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1", prompt, size, n: 1 }) });
  } catch { throw new Error("Could not reach the picture service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "OpenAI", "OPENAI_IMAGE_MODEL");
  const j = (await res.json()) as { data?: { b64_json?: string }[] };
  const b64 = j.data?.[0]?.b64_json; if (!b64) throw new Error("OpenAI returned no picture. Try again.");
  return { type: "image/png", b64 };
}

async function gemini(prompt: string): Promise<GenImage> {
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(120_000),
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }) });
  } catch { throw new Error("Could not reach the picture service (or it took too long). Try again."); }
  if (!res.ok) throw statusError(res.status, "Gemini", "GEMINI_IMAGE_MODEL");
  const j = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[]; promptFeedback?: { blockReason?: string } };
  if (j.promptFeedback?.blockReason) throw new Error("Gemini declined this description. Change it and try again.");
  const part = (j.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
  const mt = part?.inlineData?.mimeType ?? "image/png";
  if (!part?.inlineData?.data) throw new Error("Gemini returned no picture (its free tier may not include pictures). Try again, or set OPENAI_API_KEY.");
  return { type: mt === "image/jpeg" ? "image/jpeg" : mt === "image/webp" ? "image/webp" : "image/png", b64: part.inlineData.data };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function generateImage(prompt: string, width?: number, height?: number): Promise<GenImage> {
  const p = imageProvider();
  if (!p) throw new Error("Picture AI is not connected. Add OPENAI_API_KEY or GEMINI_API_KEY to the backend settings.");
  for (let attempt = 0; ; attempt++) {
    try { return p === "openai" ? await openai(prompt, width, height) : await gemini(prompt); }
    catch (e) { if (!(e instanceof Busy) || attempt >= 1) throw e; await sleep(5000); }
  }
}
