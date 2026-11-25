import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { draftFields } from "@/lib/draftfields";
import { commitDraft } from "@/lib/drafthistory";
import { imageSlots, replaceImage, type ImageSlot } from "@/lib/draftassets";
import { generateImage, hasImageKey, imagePrompt, imageProvider } from "@/lib/aiimage";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];
const LIMIT = 24, WINDOW = 3_600_000, BULK_MAX = 6;
const slotsOf = (files: DraftFile[]) => imageSlots(files, { raster: true }).filter((s) => !/logo|favicon/i.test(s.path));

type Source = { brief?: { name?: string; kind?: string; tone?: string; color?: string }; analysis?: { overview?: string; colour?: string } };
function promptFor(src: Source, slot: ImageSlot | undefined, custom?: string) {
  const subject = custom?.trim() || slot?.alt || (slot ? slot.path.replace(/^.*\//, "").replace(/\.[a-z]+$/i, "").replace(/[-_\d]+/g, " ").trim() : "") || "a welcoming, believable scene for this business";
  return imagePrompt({ subject, brand: src.brief?.name, kind: src.brief?.kind, tone: src.brief?.tone, color: src.brief?.color,
    style: [src.analysis?.overview, src.analysis?.colour].filter((x) => x && !/^not clear/i.test(x)).join(" "), width: slot?.width, height: slot?.height });
}
const safeName = (s: string) => s.replace(/^.*\//, "").replace(/\.[a-z]+$/i, "").slice(0, 30) || "image";
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;

/** Is picture AI connected, and which pictures could be generated? */
export const GET = admin<Ctx>(async (_r, c) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const slots = slotsOf(cur.files as DraftFile[]);
  return json({ available: hasImageKey(), provider: imageProvider(), max: BULK_MAX, slots: slots.map((s) => ({ path: s.path, alt: s.alt })) });
}, { superOnly: true });

const body = z.union([
  z.object({ from: z.string().min(1).max(600), prompt: z.string().trim().max(400).optional() }),
  z.object({ all: z.literal(true) }),
]);

/** Makes new pictures with AI and puts them where the old ones were (everywhere the site uses them, like an upload).
    `from` + optional `prompt`: one picture. `all`: every raster picture in the draft, up to 6 (logos are skipped). */
export const POST = admin<Ctx>(async (req, c, user) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  if (!hasImageKey()) return fail("Picture AI is not connected. Add OPENAI_API_KEY or GEMINI_API_KEY to the backend settings.", 422);
  const d = body.parse(await req.json());
  const src = cur.source as Source; let files = cur.files as DraftFile[];
  const slots = slotsOf(files);
  const targets = "all" in d ? slots.slice(0, BULK_MAX) : [slots.find((s) => s.path === d.from) ?? { path: d.from, alt: "", page: "" } as ImageSlot];
  if (!targets.length) return fail("This draft has no pictures to replace. Pictures drawn as vectors can be replaced by clicking them.", 422);
  const done: string[] = []; const failed: { path: string; error: string }[] = [];
  for (const t of targets) {
    if (await hit(`imgai:${user.id}`, LIMIT, WINDOW)) { failed.push({ path: t.path, error: `Limit reached: ${LIMIT} pictures per hour. Try again later.` }); break; }
    try {
      const img = await generateImage(promptFor(src, t, "all" in d ? undefined : d.prompt), t.width, t.height);
      if (img.b64.length > 3_400_000) throw new Error("The picture came out too large. Try again.");
      const r = replaceImage(files, t.path, { name: `ai-${safeName(t.path)}.${EXT[img.type]}`, type: img.type, b64: img.b64 });
      if (!r.ok) throw new Error(r.error);
      files = r.files; done.push(t.path);
    } catch (e) { failed.push({ path: t.path, error: (e as Error).message }); if (!("all" in d)) break; }
  }
  if (!done.length) return fail(failed[0]?.error ?? "No picture was made.", 502);
  await commitDraft(cur, files, done.length === 1 ? "Made a picture with AI" : `Made ${done.length} pictures with AI`);
  return json({ ok: true, files, textFields: draftFields(files), done, failed });
}, { superOnly: true });
