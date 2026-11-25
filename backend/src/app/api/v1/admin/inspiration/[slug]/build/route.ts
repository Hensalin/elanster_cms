import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { hasAiKey } from "@/lib/aisite";
import { buildBody, buildFromReference } from "@/lib/refbuild";
import { analysisSchema } from "@/lib/inspiration";

export const maxDuration = 300;
/** Redesign workflow: the client's brief + the reference become a brand-new original website, saved as a draft that keeps the reference link and the analysis. */
export const POST = admin<{ params: Promise<{ slug: string }> }>(async (req, ctx, user) => {
  const ref = findRef((await ctx.params).slug); if (!ref) return fail("Reference not found", 404);
  if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
  const d = buildBody.parse(await req.json());
  const row = await db.select().from(schema.referenceAnalyses).where(eq(schema.referenceAnalyses.slug, ref.slug)).then((r) => r[0]).catch(() => undefined);
  const analysis = row ? analysisSchema.safeParse(row.analysis).data ?? null : null;
  try {
    const { files, promptMd, notes } = await buildFromReference(d, ref, analysis);
    const source = { brief: d.brief, reference: { slug: ref.slug, name: ref.name, creator: ref.creator, url: ref.url }, analysis, promptMd, completion: notes };
    const [saved] = await db.insert(schema.siteDrafts).values({ name: d.brief.name, kind: "ai", source, files, createdBy: user.id }).returning({ id: schema.siteDrafts.id });
    await db.insert(schema.activityLogs).values({ userId: user.id, action: "DRAFT_CREATE", entity: "draft", entityId: saved.id, summary: `Redesign of ${d.brief.name} from reference ${ref.name}` });
    return json({ id: saved.id }, 201);
  } catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
