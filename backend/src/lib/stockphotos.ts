import { safeFetch, sniffImage } from "./netguard";

/* Free photos to fill the gap when a client did not upload their own pictures. Openverse needs no API key and its
   search can be filtered to CC0 (public domain) results, so nothing here needs attribution to be used legally —
   credit.txt still names the photographer as a courtesy. Never used for a client who gave their own photos: those
   always come first (see refbuild.ts), these only fill in what is still missing. If the search fails for any
   reason, the website is still generated without a real photo there (SVG/CSS decoration) rather than failing. */

const API = "https://api.openverse.org/v1/images/";
const UA = "ElansterCMS-StockPhotos/1.0 (fills image gaps in AI-generated websites with free, CC0 photos)";
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export type StockPhoto = { path: string; content: string; b64: true; credit: string };

export async function findStockPhotos(query: string, count: number): Promise<StockPhoto[]> {
  const out: StockPhoto[] = [];
  try {
    const url = `${API}?${new URLSearchParams({ q: query.slice(0, 100), license: "cc0", mature: "false", page_size: String(Math.min(Math.max(count * 3, 6), 20)) })}`;
    const r = await fetch(url, { headers: { "User-Agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (!r || !r.ok) return [];
    const j = (await r.json()) as { results?: { url: string; creator?: string; title?: string; foreign_landing_url?: string }[] };
    for (const item of j.results ?? []) {
      if (out.length >= count) break;
      if (!item.url) continue;
      try {
        const img = await safeFetch(item.url, { maxBytes: 6_000_000, timeoutMs: 10_000, httpsOnly: true });
        if (!img.ok) continue;
        const type = sniffImage(img.buf); if (!type || !(type in EXT)) continue;
        out.push({
          path: `images/stock-${out.length + 1}.${EXT[type]}`, content: img.buf.toString("base64"), b64: true,
          credit: `"${(item.title ?? "Untitled").slice(0, 120)}" by ${(item.creator ?? "unknown").slice(0, 60)}, CC0 (public domain)${item.foreign_landing_url ? ` — ${item.foreign_landing_url}` : ""}`,
        });
      } catch { /* this one didn't download cleanly; try the next result instead of failing the whole search */ }
    }
  } catch { /* stock photos are a nice-to-have: a search failure must never fail the whole generation */ }
  return out;
}
