import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { briefSchema } from "@/lib/aibrief";
import { hasAiKey } from "@/lib/aisite";
import { commitDraft } from "@/lib/drafthistory";
import { draftFields } from "@/lib/draftfields";
import { makeResponsive, rewriteAttributes, rewriteTexts, varyRepeats } from "@/lib/clonerewrite";
import { brandSwap, relinkDead, removeInventedStats, tidyMenu } from "@/lib/clonebrand";
import { bindContacts } from "@/lib/contactbind";
import { probeSite } from "@/lib/sitecheck";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };
const find = async (id: string) => (await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))))[0];

/** The full check: facts counted from the draft's own files (pages, links, pictures, phones, animation, leftovers). No AI, no tokens. */
export const GET = admin<Ctx>(async (_r, c) => {
  const d = await find((await c.params).id); if (!d) return fail("Not found", 404);
  const files = d.files as DraftFile[]; const b = briefSchema.safeParse((d.source as { brief?: unknown }).brief);
  return json({ checks: probeSite(files, b.success ? b.data : undefined), hasBrief: b.success });
}, { superOnly: true });

/** Fixes what a check can fix without rebuilding the site: every text is checked against the client's brief (wrong or invented facts and template wording are
    corrected, text that already fits is left alone), and the site is made safe for phones. One step in History. The layout, styles and scripts are never touched. */
export const POST = admin<Ctx>(async (_r, c, user) => {
  const cur = await find((await c.params).id); if (!cur) return fail("Not found", 404);
  if (cur.kind !== "ai") return fail("This design comes from a template, so there is nothing to check by AI.", 422);
  const brief = briefSchema.safeParse((cur.source as { brief?: unknown }).brief);
  if (!brief.success) return fail("This draft has no brief to check against. Make it from “Use as Design Reference” so the brief is saved with it.", 422);
  if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
  if (await hit(`polish:${user.id}`, 10, 3_600_000)) return fail("Limit reached: 10 full checks per hour. Try again later.", 429);
  const files = cur.files as DraftFile[];
  try {
    const t = await rewriteTexts(files, brief.data, { mode: "check" });
    // cards that share one sentence get their own, the template's name and credits go, the menu and links are put right, the site is made phone-safe
    let varied = 0; let cur2 = t.files;
    try { const v = await varyRepeats(cur2, brief.data); cur2 = v.files; varied = v.varied; } catch { /* the check above stands */ }
    try { cur2 = (await rewriteAttributes(cur2, brief.data)).files; } catch { /* the texts above stand */ }
    const ref = (cur.source as { reference?: { name?: string; creator?: string | null } }).reference;
    cur2 = brandSwap(cur2, brief.data, { refName: ref?.name, creator: ref?.creator ?? undefined, keepLogo: true }).files;
    cur2 = relinkDead(tidyMenu(removeInventedStats(cur2, brief.data).files).files).files;
    cur2 = bindContacts(cur2, brief.data).files;
    const r = makeResponsive(cur2);
    await commitDraft(cur, r.files, "Full check: texts, repeats, menu and phones", {});
    return json({ ok: true, files: r.files, textFields: draftFields(r.files), changedTexts: t.changed + varied, texts: t.texts, checks: probeSite(r.files, brief.data) });
  } catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
