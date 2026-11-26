import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { briefSchema } from "@/lib/aibrief";
import { buildBody } from "@/lib/refbuild";
import { agentProvider } from "@/lib/agent";
import { buildClaudePrompt } from "@/lib/claudeprompt";
import { claudeBuild } from "@/lib/claudebuild";
import { hit } from "@/lib/ratelimit";
import { readJob, startJob } from "@/lib/jobs";

/* "Build like Claude" (lib/claudebuild.ts): POST with promptOnly returns the big prompt made from the form, so the person can read and change it; POST without it starts
   the long agent as a background job. The draft is saved at once and updated while the AI writes, so the preview can be watched while it works. */

export const maxDuration = 60;
const body = z.object({
  name: z.string().trim().min(2).max(80), brief: briefSchema, existing: z.string().max(40_000).default(""), clientSite: z.string().trim().max(300).default(""),
  logo: buildBody.shape.logo, images: buildBody.shape.images, screens: buildBody.shape.images, prompt: z.string().max(80_000).default(""), promptOnly: z.boolean().default(false),
});
type Ctx = { params: Promise<{ slug: string }> };

const WAITING = (name: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name.replace(/[<&]/g, "")}: being built</title><style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#334155;background:#f8fafc}</style></head><body><main><h1>The AI is building this website.</h1><p>This page fills in as it works. Open it again in a few minutes.</p></main></body></html>`;

export const GET = admin<Ctx>(async (req, _c, user) => {
  const j = readJob(new URL(req.url).searchParams.get("job") ?? "", user.id); if (!j) return fail("That build is not running any more. Open Drafts to see what was saved.", 404);
  return json({ state: j.state, step: j.step, draftId: j.draftId, notes: j.notes, error: j.error });
}, { superOnly: true });

export const POST = admin<Ctx>(async (req, c, user) => {
  const ref = findRef((await c.params).slug); if (!ref) return fail("Reference not found", 404);
  const d = body.parse(await req.json());
  const promptArgs = { ref, brief: d.brief, existing: d.existing, clientSite: d.clientSite || undefined, ownImages: d.images.map((im, i) => `images/photo-${i + 1}.${im.type === "image/png" ? "png" : im.type === "image/webp" ? "webp" : "jpg"}`), hasLogo: !!d.logo, screens: d.screens.length };
  if (d.promptOnly) return json({ prompt: buildClaudePrompt(promptArgs) });
  if (!agentProvider()) return fail("Build like Claude needs the AI key: add ANTHROPIC_API_KEY (and ANTHROPIC_STRONG_MODEL=claude-opus-5-5) to the backend settings.", 422);
  if (await hit(`claude:${user.id}`, 6, 3_600_000)) return fail("Limit reached: 6 builds like this per hour. Try again later.", 429);

  const job = startJob(user.id, async (step, set) => {
    const reference = { slug: ref.slug, name: ref.name, creator: ref.creator, url: ref.url, preview: ref.preview };
    const [draft] = await db.insert(schema.siteDrafts).values({ name: d.name, kind: "ai", source: { brief: d.brief, reference, claude: { state: "building", at: new Date().toISOString() } }, files: [{ path: "index.html", content: WAITING(d.name) }], createdBy: user.id }).returning({ id: schema.siteDrafts.id });
    set({ draftId: draft.id });
    // the draft follows the AI's writes (at most every 15 seconds), so the preview shows the site taking shape
    let last = 0; let pending: DraftFile[] | null = null; let timer: ReturnType<typeof setTimeout> | null = null;
    const save = async (files: DraftFile[]) => { last = Date.now(); pending = null; await db.update(schema.siteDrafts).set({ files, updatedAt: new Date() }).where(eq(schema.siteDrafts.id, draft.id)).catch(() => {}); };
    const onFiles = (files: DraftFile[]) => { if (!files.some((f) => f.path === "index.html")) return; pending = files; if (timer) return; timer = setTimeout(() => { timer = null; if (pending) void save(pending); }, Math.max(0, 15_000 - (Date.now() - last))); };
    try {
      const r = await claudeBuild(ref, d.brief, { existing: d.existing, clientSite: d.clientSite || undefined, logo: d.logo, images: d.images, screens: d.screens, prompt: d.prompt || undefined, onStep: step, onFiles });
      if (timer) clearTimeout(timer);
      await db.update(schema.siteDrafts).set({ files: r.files, updatedAt: new Date(), source: { brief: d.brief, reference, claude: { state: "done", prompt: r.prompt, steps: r.steps, stopped: r.stopped, summary: r.summary, notes: r.notes, at: new Date().toISOString() } } }).where(eq(schema.siteDrafts.id, draft.id));
      await db.insert(schema.activityLogs).values({ userId: user.id, action: "DRAFT_CREATE", entity: "draft", entityId: draft.id, summary: `Website for ${d.brief.name} built like Claude in the design of ${ref.name} (${r.steps} steps)` });
      return { draftId: draft.id, notes: [...r.notes, ...(r.summary ? [r.summary.slice(0, 1500)] : [])] };
    } catch (e) {
      if (timer) clearTimeout(timer);
      await db.update(schema.siteDrafts).set({ source: { brief: d.brief, reference, claude: { state: "failed", error: (e as Error).message, at: new Date().toISOString() } } }).where(eq(schema.siteDrafts.id, draft.id)).catch(() => {});
      throw e;
    }
  });
  return json({ job }, 202);
}, { superOnly: true });
