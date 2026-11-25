import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { SECTION_LIBRARY, findVariant } from "@/lib/sections";
import { insertSection } from "@/lib/sectioninsert";
import { draftFields } from "@/lib/draftfields";

type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

/** The section library (names and short descriptions only — the HTML itself is only sent once a client adds one). */
export const GET = admin(async () => json({ types: SECTION_LIBRARY.map((t) => ({ key: t.key, label: t.label, variants: t.variants.map((v) => ({ id: v.id, name: v.name, description: v.description })) })) }), { superOnly: true });

const body = z.object({ file: z.string().min(1).max(200), type: z.string().min(1).max(40), variant: z.string().min(1).max(10) });
/** Adds one ready-made section (docs/ai-editor-roadmap.md §7) to a draft page, right before </main> (or </body>). */
export const PUT = admin<Ctx>(async (req, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const d = body.parse(await req.json());
  const v = findVariant(d.type, d.variant); if (!v) return fail("That section was not found", 404);
  const files = cur.files as DraftFile[];
  const file = files.find((f) => f.path === d.file); if (!file || file.b64) return fail("That page was not found", 404);
  const { html, inserted } = insertSection(file.content, v.html);
  if (!inserted) return fail("Could not find a place to add the section on that page", 422);
  const nextFiles = files.map((f) => (f.path === d.file ? { ...f, content: html } : f));
  await db.update(schema.siteDrafts).set({ files: nextFiles }).where(eq(schema.siteDrafts.id, cur.id));
  return json({ ok: true, files: nextFiles, textFields: draftFields(nextFiles) });
}, { superOnly: true });
