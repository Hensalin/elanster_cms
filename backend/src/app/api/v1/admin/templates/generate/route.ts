import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { admin, fail, json, normDomain, slugify } from "@/lib/http";
import { commitFiles, getHead, hasToken, listTree, validBranch, validRepo } from "@/lib/github";
import { syncFromGit } from "@/lib/gitsync";
import { buildAnswers, findTemplate, generateFiles } from "@/lib/templates";

export const maxDuration = 60;
const body = z.object({
  template: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/),
  name: z.string().min(2).max(80),
  slug: z.string().max(60).optional(),
  domain: z.string().max(200).default(""),
  gitRepo: z.string().trim().max(201),
  gitBranch: z.string().trim().max(100).default("main"),
  answers: z.record(z.string(), z.string().max(2000)).default({}),
});

/** Builds a new website from a template: fills in the client's answers, writes the files to their (empty) GitHub repository
    as one commit, adds the website to the CMS and reads its pages in, so it can be edited and published like any other. */
export const POST = admin(async (req, _c, user) => {
  const d = body.parse(await req.json());
  const t = await findTemplate(d.template); if (!t) return fail("That template does not exist", 404);
  const repo = d.gitRepo.replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/$/, "");
  const branch = d.gitBranch || "main";
  if (!validRepo(repo)) return fail("Write the repository as owner/name, for example Hensalin/my-website", 422);
  if (!validBranch(branch)) return fail("That branch name is not valid", 422);
  if (!hasToken()) return fail("The GitHub token is not set on the server (GITHUB_TOKEN)", 422);

  const slug = slugify(d.slug || d.name);
  const [dup] = await db.select().from(schema.websites).where(and(eq(schema.websites.slug, slug), isNull(schema.websites.deletedAt)));
  if (dup) return fail("A website with this short name already exists", 409);
  const domain = normDomain(d.domain);
  if (domain) { const [same] = await db.select().from(schema.websites).where(and(eq(schema.websites.domain, domain), isNull(schema.websites.deletedAt)));
    if (same) return fail(`This address is already connected as “${same.name}”.`, 409); }

  const { vars, missing } = buildAnswers(t, d.answers, d.name);
  if (missing.length) return fail(`Please answer: ${missing.join(", ")}`, 422);

  // Only an empty repository is used (a README / licence / .gitignore is fine), so nothing of the client's is ever overwritten.
  const head = await getHead(repo, branch);
  const existing = (await listTree(repo, head.tree)).filter((f) => !/^(readme(\.md)?|license(\.md|\.txt)?|\.gitignore)$/i.test(f.path));
  if (existing.length) return fail("This repository already has files. Create a new, empty repository for the new website.", 409);

  const files = await generateFiles(t, vars);
  await commitFiles(repo, branch, head, files.map((f) => ({ path: f.path, content: f.content })), `Create website from template “${t.name}”`);

  const [site] = await db.insert(schema.websites).values({ name: d.name, slug, domain, gitRepo: repo, gitBranch: branch }).returning();
  await db.insert(schema.activityLogs).values({ userId: user.id, websiteId: site.id, action: "WEBSITE_CREATE", entity: "website", entityId: site.id,
    summary: `Created website ${site.name} from template ${t.category}/${t.slug}` });
  let sync = null;
  try { sync = await syncFromGit(site.id, user.id); } catch (e) { sync = { error: (e as Error).message }; }
  return json({ ...site, template: t.slug, files: files.length, sync }, 201);
}, { superOnly: true });
