import { and, desc, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { briefSchema } from "@/lib/aibrief";
import { checkFiles } from "@/lib/aisite";
import { fileSchema, renderTemplateDraft } from "@/lib/drafts";

export const maxDuration = 60;
export const GET = admin(async () => {
  const rows = await db.select({ id: schema.siteDrafts.id, name: schema.siteDrafts.name, kind: schema.siteDrafts.kind, websiteId: schema.siteDrafts.websiteId,
    updatedAt: schema.siteDrafts.updatedAt, source: schema.siteDrafts.source, pages: sql<number>`jsonb_array_length(${schema.siteDrafts.files})` })
    .from(schema.siteDrafts).where(isNull(schema.siteDrafts.deletedAt)).orderBy(desc(schema.siteDrafts.updatedAt));
  return json(rows.map((r) => ({ ...r, source: undefined, template: (r.source as { template?: string })?.template ?? "" })));
}, { superOnly: true });

const body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("template"), name: z.string().trim().min(2).max(80), template: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/), answers: z.record(z.string(), z.string().max(2000)).default({}) }),
  z.object({ kind: z.literal("ai"), name: z.string().trim().min(2).max(80), brief: briefSchema, files: z.array(fileSchema).min(1).max(40) }),
]);

/** Starts a draft: a website the person can look at and change before anything is connected to GitHub. */
export const POST = admin(async (req, _c, user) => {
  const d = body.parse(await req.json());
  let source: object, files;
  if (d.kind === "template") { const r = await renderTemplateDraft(d.template, d.answers, d.name); if ("error" in r) return fail(r.error, 422); source = { template: d.template, answers: d.answers }; files = r.files; await db.insert(schema.templateEvents).values({ slug: d.template, type: "use" }).catch(() => {}); }
  else { const c = checkFiles(d.files); if (!c.ok) return fail(c.error, 422); source = { brief: d.brief }; files = c.files; }
  const [row] = await db.insert(schema.siteDrafts).values({ name: d.name, kind: d.kind, source, files, createdBy: user.id }).returning({ id: schema.siteDrafts.id });
  await db.insert(schema.activityLogs).values({ userId: user.id, action: "DRAFT_CREATE", entity: "draft", entityId: row.id, summary: `Started draft ${d.name}` });
  return json({ id: row.id }, 201);
}, { superOnly: true });
