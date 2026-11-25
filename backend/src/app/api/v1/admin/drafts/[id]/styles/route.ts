import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { draftFields } from "@/lib/draftfields";
import { commitDraft } from "@/lib/drafthistory";
import { applyVariant, generateVariants, listSections, recheckVariant } from "@/lib/sectionstyles";
import { hasAiKey } from "@/lib/aisite";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];
const LIMIT = 20, WINDOW = 3_600_000;
type Source = { brief?: { name?: string; kind?: string; tone?: string; color?: string } };

/** The blocks of one page (header, hero, events, footer…) that can be given new styles. */
export const GET = admin<Ctx>(async (req, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const page = new URL(req.url).searchParams.get("page") || "index.html";
  const f = (cur.files as DraftFile[]).find((x) => x.path === page && !x.b64);
  if (!f) return fail("That page was not found", 404);
  return json({ page, sections: listSections(f.content).map((s) => ({ index: s.index, tag: s.tag, label: s.label, kind: s.kind, start: s.start })) });
}, { superOnly: true });

const variant = z.object({ key: z.enum(["B", "C", "D"]), html: z.string().min(10).max(30_000), css: z.string().min(2).max(40_000), scope: z.string().max(12) });
const body = z.union([
  z.object({ action: z.literal("generate"), page: z.string().min(1).max(200), index: z.number().int().min(0).max(300) }),
  z.object({ action: z.literal("apply"), page: z.string().min(1).max(200), index: z.number().int().min(0).max(300), hash: z.string().max(20), variant }),
]);

/** `generate`: the AI makes 3 other designs of one section (one AI call); nothing is saved. `apply`: saves the chosen one into the draft
    (and into every page that has the identical section, such as a shared header). The result is one step in the draft's history. */
export const POST = admin<Ctx>(async (req, c, user) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const d = body.parse(await req.json());
  const files = cur.files as DraftFile[];
  const page = files.find((x) => x.path === d.page && !x.b64); if (!page) return fail("That page was not found", 404);
  const sec = listSections(page.content)[d.index]; if (!sec) return fail("That section was not found on the page. Reload and try again.", 404);

  if (d.action === "generate") {
    if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
    if (await hit(`styles:${user.id}`, LIMIT, WINDOW)) return fail(`Limit reached: ${LIMIT} style requests per hour. Try again later.`, 429);
    const src = cur.source as Source;
    try {
      const r = await generateVariants({ files, page: d.page, section: sec, brand: src.brief?.name, kind: src.brief?.kind, tone: src.brief?.tone, color: src.brief?.color });
      return json({ section: { index: sec.index, label: sec.label, kind: sec.kind, start: sec.start, end: sec.end, hash: sec.hash }, variants: r.variants });
    } catch (e) { return fail((e as Error).message, 502); }
  }

  if (sec.hash !== d.hash) return fail("The page changed since these styles were made. Make them again.", 409);
  const bad = recheckVariant(d.variant); if (bad) return fail(`This style cannot be saved (${bad}).`, 422);
  const r = applyVariant(files, d.page, sec, page.content.slice(sec.start, sec.end), d.variant);
  if (!r.ok) return fail(r.error, 409);
  await commitDraft(cur, r.files, `Changed “${sec.label.slice(0, 30)}” to style ${d.variant.key}`);
  return json({ ok: true, files: r.files, textFields: draftFields(r.files), pages: r.pages });
}, { superOnly: true });
