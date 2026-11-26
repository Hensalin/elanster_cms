import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { renderCheck } from "@/lib/rendercheck";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };

/** The rendered check: open the draft in a real headless browser at phone, tablet and desktop widths, measure what CSS cannot,
    and return screenshots. It is a separate button because it takes a few seconds and needs Chrome or Edge on the machine. */
export const POST = admin<Ctx>(async (req, c, user) => {
  if (await hit(`render:${user.id}`, 3, 60_000)) return fail("The rendered check is limited to 3 runs a minute. Try again shortly.", 429);
  const id = (await c.params).id;
  const d = await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, id), isNull(schema.siteDrafts.deletedAt))).then((r) => r[0]);
  if (!d) return fail("That draft was not found.", 404);
  const body = await req.json().catch(() => ({})) as { deep?: boolean; shots?: boolean };
  const r = await renderCheck(d.files as DraftFile[], { id: d.id, deep: !!body.deep, shots: body.shots !== false });
  return json({ available: r.available, checks: r.checks, screenshots: r.screenshots, error: r.error });
}, { superOnly: true });
