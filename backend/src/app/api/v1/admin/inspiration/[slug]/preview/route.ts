import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { isLauncherPreview, previewUrlFor } from "@/lib/inspiration";
import { UA, fetchPublic } from "@/lib/refclone";

/** Does the demo allow itself to be shown inside another website? Read from its own response headers (X-Frame-Options, CSP frame-ancestors). Cached for 6 hours. */
const framing = new Map<string, { ok: boolean; at: number }>();
async function allowsFraming(url: string): Promise<boolean> {
  const hit = framing.get(url); if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.ok;
  let ok = true;
  try {
    const r = await fetchPublic(url, { maxBytes: 4_000_000, timeoutMs: 10_000, headers: { "user-agent": UA, accept: "text/html,*/*" } });
    const xfo = (r.headers.get("x-frame-options") ?? "").toLowerCase(); const csp = r.headers.get("content-security-policy") ?? "";
    const fa = /frame-ancestors\s+([^;]*)/i.exec(csp)?.[1]?.trim();
    if (/deny|sameorigin/.test(xfo)) ok = false;
    if (fa !== undefined && !/(^|\s)(\*|https?:|https:\/\/\*)(\s|$)/.test(fa)) ok = false;   // a list of other sites only
  } catch { ok = true; }
  framing.set(url, { ok, at: Date.now() }); return ok;
}

/** The address of the creator's own public preview. `embeddable` says whether it can be framed directly; when it cannot, `live` is the CMS's own sandboxed
    read-through view of it (…/live), so the full-screen view still shows the real website inside the CMS. */
export const GET = admin<{ params: Promise<{ slug: string }> }>(async (_r, ctx) => {
  const slug = (await ctx.params).slug; const ref = findRef(slug); if (!ref) return fail("Reference not found", 404);
  const url = await previewUrlFor(ref);
  const direct = !!url && !isLauncherPreview(url) && await allowsFraming(url);
  return json({ url, embeddable: direct, live: url && !isLauncherPreview(url) && !direct ? `/api/v1/admin/inspiration/${encodeURIComponent(slug)}/live` : null });
});
