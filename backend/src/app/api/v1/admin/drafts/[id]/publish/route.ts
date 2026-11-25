import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json, normDomain, slugify } from "@/lib/http";
import { blobSha, commitFiles, getHead, hasToken, listTree, validBranch, validRepo } from "@/lib/github";
import { syncFromGit } from "@/lib/gitsync";
import { toBuffer } from "@/lib/drafts";
import { forPublish } from "@/lib/pagemanager";

export const maxDuration = 60;
const body = z.object({ slug: z.string().max(60).optional(), domain: z.string().max(200).default(""), gitRepo: z.string().trim().max(201), gitBranch: z.string().trim().max(100).default("main") });

/** The last step: connect the draft to an empty GitHub repository. The files are written as one commit and the website joins the CMS. */
export const POST = admin<{ params: Promise<{ id: string }> }>(async (req, c, user) => {
  const [draft] = await db.select().from(schema.siteDrafts).where(and(eq(schema.siteDrafts.id, (await c.params).id), isNull(schema.siteDrafts.deletedAt)));
  if (!draft) return fail("Not found", 404); if (draft.websiteId) return fail("This draft was already published", 409);
  const d = body.parse(await req.json());
  const repo = d.gitRepo.replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/$/, ""); const branch = d.gitBranch || "main";
  if (!validRepo(repo)) return fail("Write the repository as owner/name, for example Hensalin/my-website", 422);
  if (!validBranch(branch)) return fail("That branch name is not valid", 422);
  if (!hasToken()) return fail("The GitHub token is not set on the server (GITHUB_TOKEN)", 422);
  const slug = slugify(d.slug || draft.name);
  const [dup] = await db.select().from(schema.websites).where(and(eq(schema.websites.slug, slug), isNull(schema.websites.deletedAt)));
  if (dup) return fail("A website with this short name already exists", 409);
  const domain = normDomain(d.domain);
  if (domain) { const [same] = await db.select().from(schema.websites).where(and(eq(schema.websites.domain, domain), isNull(schema.websites.deletedAt)));
    if (same) return fail(`This address is already connected as “${same.name}”.`, 409); }
  const head = await getHead(repo, branch);
  if ((await listTree(repo, head.tree)).some((f) => !/^(readme(\.md)?|license(\.md|\.txt)?|\.gitignore)$/i.test(f.path))) return fail("This repository already has files. Create a new, empty repository for the new website.", 409);
  const live = forPublish(draft.files, draft.source).files;   // pages kept as drafts stay off the website
  await commitFiles(repo, branch, head, live.map((f) => ({ path: f.path, content: toBuffer(f) })), `Create website “${draft.name}”`);
  const [site] = await db.insert(schema.websites).values({ name: draft.name, slug, domain, gitRepo: repo, gitBranch: branch }).returning();
  const published = Object.fromEntries(live.map((f) => [f.path, blobSha(toBuffer(f))]));   // what was written, so a later update can tell if the repository changed meanwhile
  await db.update(schema.siteDrafts).set({ websiteId: site.id, source: { ...(draft.source as object), published } }).where(eq(schema.siteDrafts.id, draft.id));
  await db.insert(schema.activityLogs).values({ userId: user.id, websiteId: site.id, action: "WEBSITE_CREATE", entity: "website", entityId: site.id, summary: `Published draft ${draft.name} as a website` });
  let sync = null; try { sync = await syncFromGit(site.id, user.id); } catch (e) { sync = { error: (e as Error).message }; }
  return json({ ...site, files: live.length, sync }, 201);
}, { superOnly: true });
