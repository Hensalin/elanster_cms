import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { applyDraftEdits, draftFields, knownKeys } from "@/lib/draftfields";
import { commitDraft } from "@/lib/drafthistory";

type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

const body = z.object({ values: z.record(z.string().min(1).max(160), z.string().max(5000)) });

/** Saves text edits straight into a draft's own files — there is no separate "published" copy yet to protect, so the
    change takes effect immediately (unlike a live page, which keeps draft text separate until Publish). Only field
    keys the draft's own current text actually has are accepted; anything else is quietly dropped rather than trusted. */
export const PUT = admin<Ctx>(async (req, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const { values } = body.parse(await req.json());
  const files = cur.files as DraftFile[];
  const fields = draftFields(files);
  const keys = knownKeys(fields);
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) if (keys.has(k)) clean[k] = v;
  if (!Object.keys(clean).length) return json({ ok: true, changed: 0, files });
  const { files: nextFiles, changed } = applyDraftEdits(files, clean);
  if (changed) await commitDraft(cur, nextFiles, "Edited text", { coalesce: true });   // typing makes one version, not one per keystroke
  return json({ ok: true, changed, files: nextFiles, textFields: draftFields(nextFiles) });
}, { superOnly: true });
