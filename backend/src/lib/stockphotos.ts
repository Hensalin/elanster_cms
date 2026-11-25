import { safeFetch, sniffImage } from "./netguard";

/* Free photos to fill the gap when a client did not upload their own pictures. Openverse needs no API key and its
   search can be filtered to CC0 (public domain) results, so nothing here needs attribution to be used legally —
   credit.txt still names the photographer as a courtesy. Never used for a client who gave their own photos: those
   always come first (see refbuild.ts), these only fill in what is still missing. If the search fails for any
   reason, the website is still generated without a real photo there (SVG/CSS decoration) rather than failing. */

const API = "https://api.openverse.org/v1/images/";
const UA = "ElansterCMS-StockPhotos/1.0 (fills image gaps in AI-generated websites with free, CC0 photos)";
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/* Which photos may be used. The photo search does not judge pictures, so every result is checked by its own title and tags: anything adult, suggestive, about
   alcohol, gambling, weapons, violence or the occult is refused, and for a church the title or tags must also name something a church website would show
   (a church or chapel, worship, prayer, a congregation, a choir, stained glass…). A photo that fails is skipped, never used. */
export const UNSAFE = /(sex|nude|naked|nudity|lingerie|underwear|bikini|swimsuit|topless|cleavage|erotic|porn|adult|nsfw|fetish|boudoir|escort|glamou?r|\bmodel(s|ing)?\b|burlesque|stripper|\bbar\b|\bpub\b|beer|wine|cocktail|alcohol|vodka|whisk(e)?y|party|nightclub|casino|gambl|poker|cigar|smok(e|ing)|weapon|\bgun\b|rifle|knife|blood|violen|war\b|corpse|dead|skull|tattoo|halloween|satan|devil|occult|witch|demon|hell\b|zombie|horror|fashion|beauty|lips|sensual|seduc|kiss|bride|wedding dress|dating)/i;
export const CHURCH_WORDS = /(church|cathedral|chapel|abbey|basilica|minster|worship|congregation|sanctuary|\bpews?\b|altar|choir|prayer|\bpray|bible|hymn|stained glass|\bcross\b|steeple|spire|parish|sunday|baptis|communion|christian|clergy|priest|pastor|\bnave\b|monaster|cloister|nativity|candles?|rosary|vicar|bell tower|crucifix)/i;
const wantsChurch = (q: string) => /church|chapel|cathedral|worship|christian|ministry|parish/i.test(q);
const OFF_TOPIC = /(concert|\bband\b|guitar|festival|\bstage\b|nightclub|\bdj\b|athlet|sport|football|soccer|agricultur|usda|politic|protest|riot|celebrity|actor|actress|singer|rapper)/i;
export function photoOk(query: string, item: { title?: string; tags?: { name?: string }[] }): boolean {
  const title = item.title ?? ""; const tags = (item.tags ?? []).map((t) => t.name ?? "");
  const text = `${title} ${tags.join(" ")}`;
  if (UNSAFE.test(text)) return false;
  if (!wantsChurch(query)) return true;
  // for a church the TITLE must name something a church shows, or at least two different tags must; and it must not be about something else
  if (OFF_TOPIC.test(text)) return false;
  return CHURCH_WORDS.test(title) || new Set(tags.filter((t) => CHURCH_WORDS.test(t)).map((t) => t.toLowerCase())).size >= 2;
}

export type StockPhoto = { path: string; content: string; b64: true; credit: string };

export async function findStockPhotos(query: string, count: number): Promise<StockPhoto[]> {
  const out: StockPhoto[] = [];
  try {
    const url = `${API}?${new URLSearchParams({ q: query.slice(0, 100), license: "cc0", mature: "false", page_size: String(20), category: "photograph" })}`;
    const r = await fetch(url, { headers: { "User-Agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (!r || !r.ok) return [];
    const j = (await r.json()) as { results?: { url: string; creator?: string; title?: string; foreign_landing_url?: string; tags?: { name?: string }[] }[] };
    for (const item of j.results ?? []) {
      if (out.length >= count) break;
      if (!item.url || !photoOk(query, item)) continue;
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
