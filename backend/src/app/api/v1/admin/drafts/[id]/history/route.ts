import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { draftFields } from "@/lib/draftfields";
import { listHistory, moveTo } from "@/lib/drafthistory";

type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

/** The draft's saved versions (newest last) and where it is now. */
export const GET = admin<Ctx>(async (_r, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  return json(await listHistory(cur));
}, { superOnly: true });

const body = z.union([z.object({ action: z.enum(["undo", "redo"]) }), z.object({ action: z.literal("restore"), seq: z.number().int().min(1) })]);
/** Undo, redo, or restore one saved version. Nothing is deleted by moving around: every listed version stays restorable. */
export const POST = admin<Ctx>(async (req, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const d = body.parse(await req.json());
  const r = await moveTo(cur, d.action, d.action === "restore" ? d.seq : undefined);
  if ("error" in r) return fail(r.error, 422);
  const after = { ...cur, files: r.files, historySeq: r.seq };
  return json({ ok: true, files: r.files, textFields: draftFields(r.files), history: await listHistory(after) });
}, { superOnly: true });
