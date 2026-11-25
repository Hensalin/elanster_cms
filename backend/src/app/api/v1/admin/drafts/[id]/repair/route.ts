import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { repairFiles } from "@/lib/clonerepair";
import { commitDraft } from "@/lib/drafthistory";
import { draftFields } from "@/lib/draftfields";
import { probeSite } from "@/lib/sitecheck";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };

/** Repairs a copied site that lost files: see lib/clonerepair.ts. One step in History. */
export const POST = admin<Ctx>(async (_r, c) => {
  const [cur] = await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, (await c.params).id), isNull(schema.siteDrafts.deletedAt)));
  if (!cur) return fail("Not found", 404);
  const src = cur.source as { reference?: { slug?: string }; clone?: unknown };
  if (!src.clone || !src.reference?.slug) return fail("Only a copied website can be repaired.", 422);
  const ref = findRef(src.reference.slug); if (!ref?.preview || !/^https?:\/\//i.test(ref.preview)) return fail("The reference's demo address is not known any more.", 422);
  const base = ref.preview.endsWith("/") ? ref.preview : ref.preview.replace(/[^/]*$/, "");
  try {
    const r = await repairFiles(cur.files as DraftFile[], base);
    if (r.added.length) await commitDraft(cur, r.files, `Repair: added ${r.added.length} missing file(s)`, {});
    return json({ ok: true, added: r.added, left: r.left, files: r.files, textFields: draftFields(r.files), checks: probeSite(r.files) });
  } catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
