import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { cloneDemo } from "@/lib/refclone";

export const maxDuration = 300;
const body = z.object({ name: z.string().trim().min(2).max(80) });
type Ctx = { params: Promise<{ slug: string }> };

/** Copies the reference's public demo into a draft. Every word, picture and style becomes a normal draft file,
   so the person can change it with the same click-editor used anywhere else. Nothing is published from here. */
export const POST = admin<Ctx>(async (req, c, user) => {
  const ref = findRef((await c.params).slug); if (!ref) return fail("Reference not found", 404);
  const { name } = body.parse(await req.json());
  try {
    const { files, pages, assets } = await cloneDemo(ref);
    if (!files.some((f) => /\.html?$/i.test(f.path))) return fail("No pages could be copied from this demo.", 502);
    const source = { reference: { slug: ref.slug, name: ref.name, creator: ref.creator, url: ref.url, preview: ref.preview }, clone: { url: ref.preview, pages, assets, at: new Date().toISOString() } };
    const [saved] = await db.insert(schema.siteDrafts).values({ name, kind: "ai", source, files, createdBy: user.id }).returning({ id: schema.siteDrafts.id });
    await db.insert(schema.activityLogs).values({ userId: user.id, action: "DRAFT_CREATE", entity: "draft", entityId: saved.id, summary: `Copied ${pages} pages of ${ref.name} into a draft` });
    return json({ id: saved.id, pages, assets }, 201);
  } catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
