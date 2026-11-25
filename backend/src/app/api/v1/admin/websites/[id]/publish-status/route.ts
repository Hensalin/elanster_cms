import { and, eq, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { websiteRole } from "@/lib/auth";
import { admin, fail, json } from "@/lib/http";

/** How far the last publish got (for the "Publishing…" guide in the editors). Anyone who works on the website may read it. */
export const GET = admin<{ params: Promise<{ id: string }> }>(async (_r, { params }, user) => {
  const { id } = await params;
  if (!(await websiteRole(user, id))) return fail("Forbidden", 403);
  const [s] = await db.select().from(schema.websites).where(eq(schema.websites.id, id));
  if (!s || s.deletedAt) return fail("Not found", 404);
  const [a] = await db.select({ path: schema.gitFiles.path }).from(schema.gitFiles)
    .where(and(eq(schema.gitFiles.websiteId, id), like(schema.gitFiles.kind, "article%"))).limit(1);
  const dir = a?.path.includes("/") ? a.path.split("/")[0] : "blog";
  return json({ enabled: !!s.gitRepo, status: s.gitStatus, message: s.gitMessage, at: s.gitAt, domain: s.domain, articleDir: dir });
});
