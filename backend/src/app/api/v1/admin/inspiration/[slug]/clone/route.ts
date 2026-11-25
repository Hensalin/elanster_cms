import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { findRef, saveDemoLink } from "@/lib/framerrefs";
import { isLauncherPreview } from "@/lib/inspiration";
import { cloneDemo } from "@/lib/refclone";
import { briefSchema } from "@/lib/aibrief";
import { hasAiKey } from "@/lib/aisite";
import { rewriteClone } from "@/lib/clonerewrite";
import { cleanClone } from "@/lib/cloneclean";
import { repairFiles } from "@/lib/clonerepair";
import { buildBody } from "@/lib/refbuild";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 300;
// Without a brief this is the plain copy (as before). With a brief, the copy is made the client's own: every text and picture is replaced (clonerewrite.ts).
const body = z.object({ name: z.string().trim().min(2).max(80), brief: briefSchema.optional(), existing: buildBody.shape.existing, logo: buildBody.shape.logo, images: buildBody.shape.images, recolor: z.boolean().default(false), demoUrl: z.string().trim().url().max(300).refine((u) => /^https:\/\//i.test(u), "Use an https:// address").optional(), own: z.object({ html: z.string().min(20).max(400_000), css: z.string().max(400_000).default("") }).optional() });
type Ctx = { params: Promise<{ slug: string }> };

/** The client's own HTML file (and stylesheet) as the site to start from, instead of a copied demo. */
function ownSite(o: { html: string; css: string }) {
  let html = o.html;
  if (o.css && !/<link[^>]+href=["']css\/style\.css["']/i.test(html)) html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, '  <link rel="stylesheet" href="css/style.css">\n</head>') : `<link rel="stylesheet" href="css/style.css">\n${html}`;
  const files = [{ path: "index.html", content: html }, ...(o.css ? [{ path: "css/style.css", content: o.css }] : [])];
  return { files, pages: 1, assets: 0, url: "" };
}

/** Copies the reference's public demo into a draft. Every word, picture and style becomes a normal draft file,
   so the person can change it with the same click-editor used anywhere else. With a brief, the whole copy is then rewritten
   with the client's content and pictures and made safe for phones. Nothing is published from here. */
export const POST = admin<Ctx>(async (req, c, user) => {
  const ref = findRef((await c.params).slug); if (!ref) return fail("Reference not found", 404);
  const d = body.parse(await req.json());
  if (d.brief && !hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
  if (d.brief && await hit(`clone:${user.id}`, 6, 3_600_000)) return fail("Limit reached: 6 copies with your own content per hour. Try again later.", 429);
  try {
    // A marketplace link cannot be opened by the CMS, so the person gives the template's real demo address once; it is remembered for next time.
    const useDemo = !d.own && !!d.demoUrl && (!ref.preview || isLauncherPreview(ref.preview));
    if (!d.own && !useDemo && isLauncherPreview(ref.preview)) return fail("This marketplace link only opens in a browser. Paste the template's live demo address (the real website address) so it can be copied.", 422);
    const cloned = d.own ? ownSite(d.own) : await cloneDemo(useDemo ? { ...ref, preview: d.demoUrl } : ref);
    if (useDemo) saveDemoLink(ref.slug, d.demoUrl!);
    if (!cloned.files.some((f) => /\.html?$/i.test(f.path))) return fail("No pages could be copied from this demo.", 502);
    const cleaned = cleanClone(cloned.files); let files = cleaned.files; let report = null;
    // pictures a page names that the copy missed are fetched from the same place on the demo
    const demo = (useDemo ? d.demoUrl : ref.preview) ?? ""; if (!d.own && /^https?:\/\//i.test(demo)) { try { files = (await repairFiles(files, demo.endsWith("/") ? demo : demo.replace(/[^/]*$/, ""))).files; } catch { /* the copy is still usable; the editor offers a repair */ } } let pagesSource: unknown = {};
    if (d.brief) { const r = await rewriteClone(files, d.brief, { existing: d.existing, logo: d.logo, images: d.images, color: d.recolor ? d.brief.color : undefined, refName: ref.name, creator: ref.creator ?? undefined }); files = r.files; report = r.report; pagesSource = r.source; }
    const source = { reference: { slug: ref.slug, name: ref.name, creator: ref.creator, url: ref.url, preview: ref.preview }, clone: { url: ref.preview, pages: cloned.pages, assets: cloned.assets, cleaned: cleaned.report, at: new Date().toISOString(), ...(report ? { rewrite: report } : {}) }, ...(d.brief ? { brief: d.brief } : {}), ...((pagesSource as { pages?: object }).pages ? { pages: (pagesSource as { pages: object }).pages } : {}) };
    const [saved] = await db.insert(schema.siteDrafts).values({ name: d.name, kind: "ai", source, files, createdBy: user.id }).returning({ id: schema.siteDrafts.id });
    await db.insert(schema.activityLogs).values({ userId: user.id, action: "DRAFT_CREATE", entity: "draft", entityId: saved.id, summary: `Copied ${cloned.pages} pages of ${ref.name} into a draft${d.brief ? " and rewrote them with the client's content" : ""}` });
    return json({ id: saved.id, pages: cloned.pages, assets: cloned.assets, report }, 201);
  } catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
