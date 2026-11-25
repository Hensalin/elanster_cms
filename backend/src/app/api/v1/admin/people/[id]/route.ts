import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json } from "@/lib/http";

const body = z.object({
  active: z.boolean().optional(), role: z.enum(["SUPER_ADMIN", "WEBSITE_ADMIN", "EDITOR"]).optional(),
  sites: z.array(z.object({ websiteId: z.string(), role: z.enum(["WEBSITE_ADMIN", "EDITOR"]) })).optional(),
});

export const PATCH = admin<{ params: Promise<{ id: string }> }>(async (req, c, me) => {
  const { id } = await c.params; const d = body.parse(await req.json());
  if (id === me.id && (d.active === false || (d.role && d.role !== "SUPER_ADMIN"))) return fail("You can't lock yourself out. Ask another Super Admin.", 400);
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id)); if (!u || u.deletedAt) return fail("Not found", 404);
  if (d.sites?.length) {   // websites that were removed from the CMS are simply left out; unknown ones are refused
    const ids = [...new Set(d.sites.map((s) => s.websiteId))];
    const rows = await db.select({ id: schema.websites.id, deletedAt: schema.websites.deletedAt }).from(schema.websites).where(inArray(schema.websites.id, ids));
    if (rows.length !== ids.length) return fail("One of those websites does not exist. Reload the page and try again.", 422);
    const live = new Set(rows.filter((r) => !r.deletedAt).map((r) => r.id));
    d.sites = d.sites.filter((s, i, all) => live.has(s.websiteId) && all.findIndex((x) => x.websiteId === s.websiteId) === i);
  }
  // One role per person: an Editor is an Editor on every website, a Website Admin is an admin on every website.
  // (Before, lowering someone to Editor kept their old "Website Admin" on the websites they already had, so they could still publish.)
  const siteRole = d.role === "EDITOR" || d.role === "WEBSITE_ADMIN" ? d.role : null;
  if (siteRole && d.sites) d.sites = d.sites.map((s) => ({ ...s, role: siteRole }));
  const set: Record<string, unknown> = {}; if (d.active !== undefined) set.active = d.active; if (d.role) set.role = d.role;
  if (Object.keys(set).length) await db.update(schema.users).set(set).where(eq(schema.users.id, id));
  if (d.sites) {
    await db.delete(schema.websiteUsers).where(eq(schema.websiteUsers.userId, id));
    if (d.sites.length) await db.insert(schema.websiteUsers).values(d.sites.map((s) => ({ userId: id, websiteId: s.websiteId, role: s.role })));
  } else if (siteRole) await db.update(schema.websiteUsers).set({ role: siteRole }).where(eq(schema.websiteUsers.userId, id));
  await db.insert(schema.activityLogs).values({ userId: me.id, action: "USER_UPDATE", summary: `${me.name} updated ${u.name}${d.role && d.role !== u.role ? ` (role: ${d.role === "EDITOR" ? "Editor" : d.role === "WEBSITE_ADMIN" ? "Website Admin" : "Super Admin"})` : ""}${d.active === true ? " (approved)" : d.active === false ? " (switched off)" : ""}` });
  return json({ ok: true });
}, { superOnly: true });

export const DELETE = admin<{ params: Promise<{ id: string }> }>(async (_r, c, me) => {
  const { id } = await c.params; if (id === me.id) return fail("You can't delete yourself.", 400);
  await db.update(schema.users).set({ deletedAt: new Date(), active: false }).where(eq(schema.users.id, id));
  return json({ ok: true });
}, { superOnly: true });
