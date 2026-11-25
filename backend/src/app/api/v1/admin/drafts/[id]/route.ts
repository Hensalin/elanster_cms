import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { checkFiles } from "@/lib/aisite";
import { fileSchema, renderTemplateDraft } from "@/lib/drafts";
import { draftFields } from "@/lib/draftfields";
import { commitDraft } from "@/lib/drafthistory";

type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

/** `textFields`: every piece of text on the draft's own pages, click-editable with PUT .../edit — see docs/ai-editor-roadmap.md Phase A. */
export const GET = admin<Ctx>(async (_r, c) => {
  const d = await find((await c.params).id); if (!d) return fail("Not found", 404);
  return json({ ...d, textFields: draftFields(d.files as DraftFile[]) });
}, { superOnly: true });

const put = z.object({ name: z.string().trim().min(2).max(80).optional(), answers: z.record(z.string(), z.string().max(2000)).optional(), files: z.array(fileSchema).min(1).max(40).optional(), label: z.string().trim().max(100).optional() });
/** Changes a draft: new name, new answers (a template draft is built again), or new files (an AI draft after a change request). */
export const PUT = admin<Ctx>(async (req, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const d = put.parse(await req.json()); const name = d.name ?? cur.name; const src = cur.source as { template?: string; answers?: Record<string, string>; brief?: object };
  const set: Partial<typeof schema.siteDrafts.$inferInsert> = { name };
  if (cur.kind === "template" && (d.answers || d.name)) {
    const answers = d.answers ?? src.answers ?? {}; const r = await renderTemplateDraft(src.template!, answers, name); if ("error" in r) return fail(r.error, 422);
    set.files = r.files; set.source = { template: src.template, answers };
  } else if (cur.kind === "ai" && d.files) {
    const k = checkFiles(d.files.filter((f) => !f.b64)); if (!k.ok) return fail(k.error, 422);
    // The AI only returns text files: keep the draft's pictures (logo, photos, replaced images) that the new files don't replace.
    const paths = new Set(k.files.map((f) => f.path));
    set.files = [...k.files, ...(cur.files as DraftFile[]).filter((f) => (f.b64 || /^images\/.+\.svg$/i.test(f.path)) && !paths.has(f.path))];
  }
  // An AI change is recorded in the draft's history (undo / redo); a template draft is rebuilt from its answers and is not.
  if (cur.kind === "ai" && set.files) { const { files: next, ...rest } = set; await commitDraft(cur, next as DraftFile[], d.label || "AI change", { set: rest }); }
  else await db.update(schema.siteDrafts).set(set).where(eq(schema.siteDrafts.id, cur.id));
  return json({ ok: true, files: set.files });
}, { superOnly: true });

export const DELETE = admin<Ctx>(async (_r, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  await db.update(schema.siteDrafts).set({ deletedAt: new Date() }).where(eq(schema.siteDrafts.id, cur.id)); return json({ ok: true });
}, { superOnly: true });
