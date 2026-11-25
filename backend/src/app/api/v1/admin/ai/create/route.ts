import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json, normDomain, slugify } from "@/lib/http";
import { commitFiles, getHead, hasToken, listTree, validBranch, validRepo } from "@/lib/github";
import { syncFromGit } from "@/lib/gitsync";
import { checkFiles } from "@/lib/aisite";

export const maxDuration = 60;
const body = z.object({
  name: z.string().min(2).max(80), slug: z.string().max(60).optional(), domain: z.string().max(200).default(""),
  gitRepo: z.string().trim().max(201), gitBranch: z.string().trim().max(100).default("main"),
  files: z.array(z.object({ path: z.string().max(100), content: z.string().max(400_000) })).min(1).max(40),
});

/** Saves an AI-made website: the files go into the client's empty GitHub repository, the website is added to the CMS and its pages are read in. */
export const POST = admin(async (req, _c, user) => {
  const d = body.parse(await req.json());
  const checked = checkFiles(d.files); if (!checked.ok) return fail(checked.error, 422);
  const repo = d.gitRepo.replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/$/, ""); const branch = d.gitBranch || "main";
  if (!validRepo(repo)) return fail("Write the repository as owner/name, for example Hensalin/my-website", 422);
  if (!validBranch(branch)) return fail("That branch name is not valid", 422);
  if (!hasToken()) return fail("The GitHub token is not set on the server (GITHUB_TOKEN)", 422);
  const slug = slugify(d.slug || d.name);
  const [dup] = await db.select().from(schema.websites).where(and(eq(schema.websites.slug, slug), isNull(schema.websites.deletedAt)));
  if (dup) return fail("A website with this short name already exists", 409);
  const domain = normDomain(d.domain);
  if (domain) { const [same] = await db.select().from(schema.websites).where(and(eq(schema.websites.domain, domain), isNull(schema.websites.deletedAt)));
    if (same) return fail(`This address is already connected as “${same.name}”.`, 409); }
  const head = await getHead(repo, branch);
  const existing = (await listTree(repo, head.tree)).filter((f) => !/^(readme(\.md)?|license(\.md|\.txt)?|\.gitignore)$/i.test(f.path));
  if (existing.length) return fail("This repository already has files. Create a new, empty repository for the new website.", 409);
  await commitFiles(repo, branch, head, checked.files.map((f) => ({ path: f.path, content: Buffer.from(f.content, "utf8") })), "Create website with AI");
  const [site] = await db.insert(schema.websites).values({ name: d.name, slug, domain, gitRepo: repo, gitBranch: branch }).returning();
  await db.insert(schema.activityLogs).values({ userId: user.id, websiteId: site.id, action: "WEBSITE_CREATE", entity: "website", entityId: site.id, summary: `Created website ${site.name} with AI` });
  let sync = null; try { sync = await syncFromGit(site.id, user.id); } catch (e) { sync = { error: (e as Error).message }; }
  return json({ ...site, files: checked.files.length, sync }, 201);
}, { superOnly: true });
