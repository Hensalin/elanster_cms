import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { DraftFile } from "@/db/schema";
import { admin, fail, json } from "@/lib/http";
import { blobSha, commitFiles, getHead, hasToken, listTree } from "@/lib/github";
import { syncFromGit } from "@/lib/gitsync";
import { toBuffer } from "@/lib/drafts";
import { forPublish } from "@/lib/pagemanager";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ force: z.boolean().default(false), dry: z.boolean().default(false) });

/** Sends the changes of an already published draft to its website's GitHub repository as one commit: new and changed pages and files are written,
    pages and files the draft removed are deleted (only files this draft itself published earlier, never anything else in the repository),
    and pages kept as drafts stay off. If someone changed one of those files in the repository since the last publish, nothing is written unless `force`. */
export const POST = admin<Ctx>(async (req, c, user) => {
  const [draft] = await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, (await c.params).id), isNull(schema.siteDrafts.deletedAt)));
  if (!draft) return fail("Not found", 404);
  if (!draft.websiteId) return fail("This draft is not a website yet. Use “Connect GitHub and publish” first.", 409);
  const d = body.parse(await req.json().catch(() => ({})));
  const [site] = await db.select().from(schema.websites).where(eq(schema.websites.id, draft.websiteId));
  if (!site?.gitRepo) return fail("This website is not connected to a GitHub repository.", 422);
  if (!hasToken()) return fail("The GitHub token is not set on the server (GITHUB_TOKEN)", 422);
  const src = draft.source as { published?: Record<string, string> };
  const before = src.published ?? {};
  const live = forPublish(draft.files as DraftFile[], draft.source).files;
  const want = new Map(live.map((f) => [f.path, toBuffer(f)] as const));
  const head = await getHead(site.gitRepo, site.gitBranch || "main");
  const tree = new Map((await listTree(site.gitRepo, head.tree)).map((t) => [t.path, t.sha] as const));
  const changes: { path: string; content: Buffer | null }[] = []; const conflicts: string[] = []; const nowShas: Record<string, string> = {};
  for (const [path, buf] of want) {
    const sha = blobSha(buf); nowShas[path] = sha; const there = tree.get(path);
    if (there === sha) continue;
    if (there && before[path] && there !== before[path]) conflicts.push(path);
    else if (there && !before[path]) conflicts.push(path);   // the repository has a file of that name this draft never wrote
    changes.push({ path, content: buf });
  }
  for (const path of Object.keys(before)) if (!want.has(path) && tree.has(path)) { if (tree.get(path) !== before[path]) conflicts.push(path); changes.push({ path, content: null }); }
  const summary = { added: changes.filter((x) => x.content && !tree.has(x.path)).map((x) => x.path), changed: changes.filter((x) => x.content && tree.has(x.path)).map((x) => x.path), removed: changes.filter((x) => !x.content).map((x) => x.path), skipped: forPublish(draft.files as DraftFile[], draft.source).skipped, conflicts };
  if (d.dry || !changes.length) return json({ ok: true, dry: true, nothing: !changes.length, ...summary });
  if (conflicts.length && !d.force) return json({ error: "The website's repository has newer changes to some of these files. Review them, then publish again with “Overwrite” if you are sure.", ...summary }, 409);
  await commitFiles(site.gitRepo, site.gitBranch || "main", head, changes, `Update website from the editor: ${summary.added.length} added, ${summary.changed.length} changed, ${summary.removed.length} removed`);
  await db.update(schema.siteDrafts).set({ source: { ...(draft.source as object), published: nowShas } }).where(eq(schema.siteDrafts.id, draft.id));
  await db.insert(schema.activityLogs).values({ userId: user.id, websiteId: site.id, action: "WEBSITE_UPDATE", entity: "website", entityId: site.id, summary: `Published editor changes to ${site.name} (${changes.length} files)` });
  let sync = null; try { sync = await syncFromGit(site.id, user.id); } catch (e) { sync = { error: (e as Error).message }; }
  return json({ ok: true, ...summary, sync });
}, { superOnly: true });
