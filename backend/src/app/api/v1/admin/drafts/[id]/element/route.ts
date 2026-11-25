import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { draftFields } from "@/lib/draftfields";
import { commitDraft } from "@/lib/drafthistory";
import { recolorSvg, setElementAttr, setElementAttrs, setElementStyle } from "@/lib/elementstyle";
import { repointImage } from "@/lib/draftassets";
import { duplicateElement, removeElement } from "@/lib/elementremove";
import { embedSrc, safeUrl } from "@/lib/elements";
import { applyVariant, deleteSection, duplicateSection, instructSection, listSections, moveSection, toggleSection } from "@/lib/sectionstyles";
import { setThemeVars } from "@/lib/theme";
import { hasAiKey } from "@/lib/aisite";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

const where = { page: z.string().min(1).max(200), path: z.array(z.number().int().min(0).max(5000)).min(1).max(40), tags: z.array(z.string().max(20)).min(1).max(40) };
const body = z.union([
  z.object({ op: z.literal("style"), ...where, props: z.record(z.string().max(30), z.string().max(180)) }),
  z.object({ op: z.literal("attrs"), ...where, attrs: z.record(z.string().max(30), z.string().max(200)) }),
  z.object({ op: z.literal("link"), ...where, href: z.string().trim().max(500) }),
  z.object({ op: z.literal("video"), ...where, url: z.string().trim().max(500) }),
  z.object({ op: z.literal("svgcolor"), page: z.string().min(1).max(200), index: z.number().int().min(0).max(5000), color: z.string().max(40) }),
  z.object({ op: z.literal("reuse"), from: z.string().min(1).max(600), to: z.string().min(1).max(300) }),
  z.object({ op: z.literal("theme"), vars: z.record(z.string().max(60), z.string().max(180)) }),
  z.object({ op: z.literal("section"), page: z.string().min(1).max(200), index: z.number().int().min(0).max(300), action: z.enum(["up", "down", "first", "last", "delete", "duplicate", "hide", "show"]) }),
  z.object({ op: z.literal("remove"), ...where }),
  z.object({ op: z.literal("duplicate"), ...where }),
  z.object({ op: z.literal("instruct"), page: z.string().min(1).max(200), index: z.number().int().min(0).max(300), instruction: z.string().trim().min(3).max(500) }),
]);

type Source = { brief?: { name?: string; tone?: string } };
/** Single changes made from the editor's right-hand panel: an element's colour, size or alignment, a link's address, a video's address, an icon's colours,
    a picture chosen from the library, a section moved or deleted, or one section changed by the AI. Each is one step in the draft's History. */
export const PUT = admin<Ctx>(async (req, c, user) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  const d = body.parse(await req.json());
  const files = cur.files as DraftFile[];
  const done = async (next: DraftFile[], label: string, coalesce = false) => { await commitDraft(cur, next, label, { coalesce }); return json({ ok: true, files: next, textFields: draftFields(next) }); };

  switch (d.op) {
    case "style": { const r = setElementStyle(files, d.page, d.path, d.tags, d.props); return r.ok ? done(r.files, "Changed style", true) : fail(r.error, 422); }
    case "attrs": { const r = setElementAttrs(files, d.page, d.path, d.tags, d.attrs); return r.ok ? done(r.files, "Changed details", true) : fail(r.error, 422); }
    case "theme": { const r = setThemeVars(files, d.vars); return r.ok ? done(r.files, "Changed brand styles", true) : fail(r.error, 422); }
    case "link": {
      const url = safeUrl(d.href); if (!d.href || (url === "#" && !d.href.startsWith("#"))) return fail("That is not a link address. Use https://…, a page like about.html, or #section.", 422);
      const r = setElementAttr(files, d.page, d.path, d.tags, "href", url); return r.ok ? done(r.files, "Changed a link") : fail(r.error, 422);
    }
    case "video": {
      const src = embedSrc(d.url); if (!src) return fail("Paste an address from YouTube, Vimeo, Spotify, SoundCloud or Apple Music / Podcasts.", 422);
      const r = setElementAttr(files, d.page, d.path, d.tags, "src", src); return r.ok ? done(r.files, "Changed a video") : fail(r.error, 422);
    }
    case "svgcolor": { const r = recolorSvg(files, d.page, d.index, d.color); return r.ok ? done(r.files, "Recoloured an icon", true) : fail(r.error, 422); }
    case "reuse": { const r = repointImage(files, d.from, d.to); return r.ok ? done(r.files, "Chose a picture") : fail(r.error, 422); }
    case "section": {
      const label = { up: "Moved a section up", down: "Moved a section down", first: "Moved a section to the top", last: "Moved a section to the bottom", delete: "Deleted a section", duplicate: "Duplicated a section", hide: "Hid a section", show: "Showed a section" }[d.action];
      const r = d.action === "delete" ? deleteSection(files, d.page, d.index)
        : d.action === "duplicate" ? duplicateSection(files, d.page, d.index)
          : d.action === "hide" || d.action === "show" ? toggleSection(files, d.page, d.index, d.action === "hide")
            : moveSection(files, d.page, d.index, d.action);
      return r.ok ? done(r.files, label) : fail(r.error, 422);
    }
    case "remove": { const r = removeElement(files, d.page, d.path, d.tags); return r.ok ? done(r.files, "Removed an element") : fail(r.error, 422); }
    case "duplicate": { const r = duplicateElement(files, d.page, d.path, d.tags); return r.ok ? done(r.files, "Duplicated an element") : fail(r.error, 422); }
    case "instruct": {
      if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
      if (await hit(`styles:${user.id}`, 20, 3_600_000)) return fail("Limit reached: 20 AI requests per hour. Try again later.", 429);
      const page = files.find((x) => x.path === d.page && !x.b64); if (!page) return fail("That page was not found", 404);
      const sec = listSections(page.content)[d.index]; if (!sec) return fail("That part of the page was not found. Click it again.", 404);
      const src = cur.source as Source;
      try {
        const { variant, original } = await instructSection({ files, page: d.page, section: sec, instruction: d.instruction, brand: src.brief?.name, tone: src.brief?.tone });
        const r = applyVariant(files, d.page, sec, original, variant); if (!r.ok) return fail(r.error, 409);
        return done(r.files, `AI: ${d.instruction.slice(0, 60)}`);
      } catch (e) { return fail((e as Error).message, 502); }
    }
  }
}, { superOnly: true });
