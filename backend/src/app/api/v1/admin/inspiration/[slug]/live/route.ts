import { admin, fail } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { previewUrlFor } from "@/lib/inspiration";
import { UA, fetchPublic } from "@/lib/refclone";

export const maxDuration = 60;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** A read-through view of a reference's public demo, for demos that refuse to be shown inside another website (Webflow sites do). The page is fetched
    from the address stored with the reference (never one typed by a person), through the SSRF-safe fetch, and nothing is saved. A <base> tag makes its
    pictures and styles load from the creator's own site; links open in a new tab. The response carries a sandbox policy, so the page's scripts can
    never reach the CMS: they run without access to its cookies or pages. */
export const GET = admin<{ params: Promise<{ slug: string }> }>(async (_r, ctx) => {
  const ref = findRef((await ctx.params).slug); if (!ref) return fail("Reference not found", 404);
  const url = await previewUrlFor(ref); if (!url) return fail("This listing has no public demo address.", 404);
  let r; try { r = await fetchPublic(url, { maxBytes: 4_000_000, timeoutMs: 15_000, headers: { "user-agent": UA, accept: "text/html,*/*" } }); } catch { return fail("The demo could not be opened right now.", 502); }
  if (!r.ok) return fail("The demo could not be opened right now.", 502);
  let html = r.text();
  html = html.replace(/<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi, "").replace(/<base\b[^>]*>/gi, "");
  const base = `<base href="${esc(r.url.toString())}" target="_blank">`;
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, `<head$1>${base}`) : base + html;
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "sandbox allow-scripts allow-popups allow-forms", "x-frame-options": "SAMEORIGIN", "cache-control": "private, max-age=300", "referrer-policy": "no-referrer" } });
});
