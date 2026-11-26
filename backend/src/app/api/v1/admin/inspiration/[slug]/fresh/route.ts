import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { briefSchema } from "@/lib/aibrief";
import { hasAiKey } from "@/lib/aisite";
import { freshBuild } from "@/lib/freshbuild";
import { buildBody } from "@/lib/refbuild";
import { hit } from "@/lib/ratelimit";
import { readJob, startJob } from "@/lib/jobs";

export const maxDuration = 60;
const body = z.object({ name: z.string().trim().min(2).max(80), brief: briefSchema, existing: buildBody.shape.existing, logo: buildBody.shape.logo, images: buildBody.shape.images, screens: buildBody.shape.images });
type Ctx = { params: Promise<{ slug: string }> };

/** How a fresh build that was started is going (the screen asks every few seconds). */
export const GET = admin<Ctx>(async (req, _c, user) => {
  const j = readJob(new URL(req.url).searchParams.get("job") ?? "", user.id); if (!j) return fail("That build is not running any more. Start it again.", 404);
  return json({ state: j.state, step: j.step, draftId: j.draftId, pages: j.pages, notes: j.notes, error: j.error });
}, { superOnly: true });

/** Starts a FRESH website in the reference's design, written from the client's own content (lib/freshbuild.ts), and answers at once with a job. It needs no copy of the
    reference, so it works for every reference, including builder sites and marketplace listings that cannot be copied. */
export const POST = admin<Ctx>(async (req, c, user) => {
  const ref = findRef((await c.params).slug); if (!ref) return fail("Reference not found", 404);
  if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
  const d = body.parse(await req.json());
  if (await hit(`fresh:${user.id}`, 8, 3_600_000)) return fail("Limit reached: 8 new websites per hour. Try again later.", 429);
  const job = startJob(user.id, async (step) => {
    const r = await freshBuild(ref, d.brief, { existing: d.existing, logo: d.logo, images: d.images, screens: d.screens, onStep: step });
    step("Saving the draft…");
    const source = { brief: d.brief, reference: { slug: ref.slug, name: ref.name, creator: ref.creator, url: ref.url, preview: ref.preview }, fresh: { design: r.plan.design, pages: r.plan.pages.map((p) => ({ file: p.file, name: p.name })), notes: r.notes, at: new Date().toISOString() } };
    const [saved] = await db.insert(schema.siteDrafts).values({ name: d.name, kind: "ai", source, files: r.files, createdBy: user.id }).returning({ id: schema.siteDrafts.id });
    await db.insert(schema.activityLogs).values({ userId: user.id, action: "DRAFT_CREATE", entity: "draft", entityId: saved.id, summary: `Fresh website for ${d.brief.name} in the design of ${ref.name}` });
    return { draftId: saved.id, pages: r.plan.pages.length, notes: r.notes, report: r.report };
  });
  return json({ job }, 202);
}, { superOnly: true });
