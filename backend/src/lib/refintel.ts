import { sniffImage, safeFetch } from "./netguard";
import type { AIImage } from "./ai";
import type { Ref } from "./framerrefs";
import { detectReferenceDesign } from "./refdesign";

/* What the AI is shown about a reference so it can design a NEW website in its look, the way a person would after looking at it: the reference's real fonts, colours, sizes,
   radii, widths and section order (read from its live page, no AI), and its cover picture (the listing's own preview image) so the model can SEE the style. Nothing of the
   reference's words, pictures or code is passed on as content. */

export type RefIntel = { facts: string; cover?: AIImage };

export async function refIntel(ref: Ref): Promise<RefIntel> {
  const measured = await detectReferenceDesign(ref).catch(() => "");
  // Label what this is: values measured from the live page. Anything not listed was NOT observed and must not be guessed into a fact; none of it is information about the client.
  const facts = measured.trim() ? `OBSERVED on the reference's live page (measured, not guessed; anything not listed here was not observed). This describes the reference's design only, never the client:\n${measured.trim()}` : "";
  let cover: AIImage | undefined;
  for (const url of [ref.thumb, ref.image].filter((u): u is string => !!u && /^https:\/\//i.test(u)).slice(0, 2)) {
    try {
      const r = await safeFetch(url, { maxBytes: 4_000_000, timeoutMs: 12_000, httpsOnly: true, headers: { "user-agent": "ElansterCMS-DesignResearch/1.0", accept: "image/*" } }); if (!r.ok) continue;
      const type = sniffImage(r.buf); if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") continue;
      cover = { type, b64: r.buf.toString("base64") }; break;
    } catch { /* try the next picture */ }
  }
  return { facts, cover };
}
