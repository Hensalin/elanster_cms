import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { findTemplate, listTemplates, templateFiles } from "@/lib/templates";
import { light } from "@/lib/gallery";

/** One template with its questions, its file list and similar designs. Looking at it counts as a view (for "Trending"). */
export const GET = admin<{ params: Promise<{ slug: string }> }>(async (_r, ctx) => {
  const t = await findTemplate((await ctx.params).slug); if (!t) return fail("Template not found", 404);
  await db.insert(schema.templateEvents).values({ slug: t.slug, type: "view" }).catch(() => {});
  const files = (await templateFiles(t)).map((f) => ({ path: f.path, bytes: f.content.length }));
  const similar = (await listTemplates()).filter((x) => x.category === t.category && x.slug !== t.slug).slice(0, 6).map(light);
  return json({ ...light(t), questions: t.questions, files, similar, source: t.source ?? null, licence: t.source ? t.source.license : "Original design, free to use and change in this CMS" });
});
