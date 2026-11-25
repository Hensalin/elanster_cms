import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { commitDraft } from "@/lib/drafthistory";
import { draftFields } from "@/lib/draftfields";
import { fillFrames, frameSlots } from "@/lib/fillimages";

export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

/** How many picture places are blank (a plain frame instead of a picture). */
export const GET = admin<Ctx>(async (_r, c) => {
  const d = await find((await c.params).id); if (!d) return fail("Not found", 404);
  return json({ blank: frameSlots(d.files as DraftFile[]).length });
}, { superOnly: true });

/** Fills every blank picture place with a sample picture: a free online photo that fits the site, or a drawn sample scene. One step in History. */
export const POST = admin<Ctx>(async (_r, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const files = cur.files as DraftFile[]; const kind = ((cur.source as { brief?: { kind?: string } }).brief?.kind ?? "community").toString();
  const r = await fillFrames(files, kind);
  if (r.files === files) return json({ ok: true, online: 0, drawn: 0, files, textFields: draftFields(files), blank: 0 });
  await commitDraft(cur, r.files, `Filled ${r.online + r.drawn} blank picture(s) with sample pictures`, {});
  return json({ ok: true, online: r.online, drawn: r.drawn, files: r.files, textFields: draftFields(r.files), blank: frameSlots(r.files).length });
}, { superOnly: true });
