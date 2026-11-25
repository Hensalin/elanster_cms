import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { SECTION_LIBRARY, findVariant } from "@/lib/sections";
import { ELEMENT_LIBRARY, elementMeta, renderElement } from "@/lib/elements";
import { insertAt, insertSection } from "@/lib/sectioninsert";
import { listSections } from "@/lib/sectionstyles";
import { bindTokens, siteTokens } from "@/lib/sitetokens";
import { draftFields } from "@/lib/draftfields";
import { commitDraft } from "@/lib/drafthistory";

type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

/** What can be inserted: ready-made sections (with their HTML, so the picker can show a live preview of each style) and elements
    (names and the details each asks for; an element's HTML is only built when one is added). */
export const GET = admin(async () => json({
  types: SECTION_LIBRARY.map((t) => ({ key: t.key, label: t.label, variants: t.variants.map((v) => ({ id: v.id, name: v.name, description: v.description, html: v.html })) })),
  elements: elementMeta(),
}), { superOnly: true });

const body = z.object({
  file: z.string().min(1).max(200), kind: z.enum(["section", "element"]).default("section"),
  type: z.string().min(1).max(40), variant: z.string().min(1).max(10),
  params: z.record(z.string().max(40), z.string().max(400)).default({}),
  after: z.number().int().min(0).max(300).optional(),   // index of the section (from drafts/[id]/styles GET) to insert after; left out = end of the page
});
/** Adds one section or element to a draft page: right after the chosen section, or at the end of the page's main area. One step in History. */
export const PUT = admin<Ctx>(async (req, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const d = body.parse(await req.json());
  const files = cur.files as DraftFile[];
  const file = files.find((f) => f.path === d.file); if (!file || file.b64) return fail("That page was not found", 404);

  let snippet: string; let extra: { path: string; content: string }[] = []; let what: string;
  if (d.kind === "element") {
    const r = renderElement(d.type, d.variant, d.params, new Set(files.map((f) => f.path)));
    if ("error" in r) return fail(r.error, 422);
    snippet = r.html; extra = r.files; what = ELEMENT_LIBRARY.find((t) => t.key === d.type)?.label ?? "element";
  } else {
    const v = findVariant(d.type, d.variant); if (!v) return fail("That section was not found", 404);
    snippet = v.html; what = SECTION_LIBRARY.find((t) => t.key === d.type)?.label ?? "section";
  }

  snippet = bindTokens(snippet, siteTokens(files, d.file));   // the block uses this site's own colour variables, not our blue fallbacks
  let html: string; let where = "";
  if (d.after !== undefined) {
    const sec = listSections(file.content)[d.after]; if (!sec) return fail("That place on the page was not found. Reload and try again.", 404);
    html = insertAt(file.content, snippet, sec.kind === "footer" ? sec.start : sec.end);   // never after the footer: the new block goes above it
    where = sec.kind === "footer" ? ` above the footer` : ` after “${sec.label.slice(0, 28)}”`;
  } else {
    const r = insertSection(file.content, snippet);
    if (!r.inserted) return fail("Could not find a place to add it on that page", 422);
    html = r.html;
  }
  const nextFiles = [...files.map((f) => (f.path === d.file ? { ...f, content: html } : f)), ...extra.map((e) => ({ path: e.path, content: e.content }))];
  await commitDraft(cur, nextFiles, `Added ${what.toLowerCase()}${where}`);
  return json({ ok: true, files: nextFiles, textFields: draftFields(nextFiles) });
}, { superOnly: true });
