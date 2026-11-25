import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { hasAiKey } from "@/lib/aisite";

/** One reference with its saved design observations (if they were already written). */
export const GET = admin<{ params: Promise<{ slug: string }> }>(async (_r, ctx) => {
  const ref = findRef((await ctx.params).slug); if (!ref) return fail("Reference not found", 404);
  const row = await db.select().from(schema.referenceAnalyses).where(eq(schema.referenceAnalyses.slug, ref.slug)).then((r) => r[0]).catch(() => undefined);
  return json({ ...ref, analysis: row?.analysis ?? null, aiReady: hasAiKey() });
});
