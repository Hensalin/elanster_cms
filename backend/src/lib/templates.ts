import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { PACKS, buildRecipes, recipeFiles, recipeName, recipePrice, recipeQuestions, recipeSlug, recipeTags, STYLES, type Recipe } from "./catalog/engine";

/* Website templates. A template is a normal static website folder under backend/templates/<category>/<slug>/ with a template.json
   (name, description, questions). Text files may hold {{key}} placeholders and {{#each key}}...{{this}}...{{/each}} loops;
   the client's answers are filled in (HTML-escaped) when a website is generated. Nothing a client types is ever used as a file path. */

const ROOT = path.join(process.cwd(), "templates");
const NAME = /^[a-z0-9][a-z0-9-]{0,59}$/;
const TEXT = /\.(html?|css|js|json|xml|txt|svg|md)$/i;

const question = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: z.string().max(120),
  type: z.enum(["text", "textarea", "color", "list"]).default("text"),
  default: z.string().max(2000).default(""),
  required: z.boolean().default(false),
  help: z.string().max(200).default(""),
});
const meta = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(300).default(""),
  questions: z.array(question).max(40).default([]),
  // Where a ready-made template came from and under which licence (shown to the admin; the licence file travels with the site).
  source: z.object({ name: z.string(), url: z.string(), license: z.string(), note: z.string().optional() }).optional(),
});
export type Question = z.infer<typeof question>;
export type Template = z.infer<typeof meta> & {
  slug: string; category: string; creator: string;
  price: number; added: string; style: string; tags: string[]; score: number;   // price is only shown (nothing is charged); score = editor's baseline for "best"
  recipe?: Recipe;                                                                // set for catalog templates, which are built from a recipe instead of a folder
};
const BASE_DATE = Date.UTC(2026, 5, 1); const DAY = 86_400_000;

const dirs = async (p: string) => (await readdir(p, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory() && NAME.test(d.name)).map((d) => d.name);

let cache: { at: number; list: Template[] } | null = null;   // the folder is scanned at most once a minute
export async function listTemplates(): Promise<Template[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.list;
  const out: Template[] = [];
  for (const category of await dirs(ROOT)) for (const slug of await dirs(path.join(ROOT, category))) {
    try {
      const m = meta.parse(JSON.parse(await readFile(path.join(ROOT, category, slug, "template.json"), "utf8")));
      out.push({ ...m, slug, category, creator: m.source?.name ?? "Elanster Studio", price: 0, added: new Date(BASE_DATE).toISOString().slice(0, 10), style: m.source ? "open-source" : "handmade", tags: [m.source ? "open licence" : "handmade"], score: m.source ? 60 : 50 });
    } catch (e) { console.warn(`Template ${category}/${slug} skipped:`, (e as Error).message); }
  }
  const rs = buildRecipes();
  rs.forEach((rc, i) => out.push({ slug: recipeSlug(rc), category: rc.cat, creator: "Elanster Studio", name: recipeName(rc), description: `${PACKS[rc.cat].name} website — ${STYLES[rc.style].blurb}`, questions: recipeQuestions(rc),
    price: recipePrice(rc), added: new Date(BASE_DATE + (i % 150) * DAY).toISOString().slice(0, 10), style: rc.style, tags: recipeTags(rc), score: 40 + ((rc.seed >> 3) % 55), recipe: rc }));
  out.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  cache = { at: Date.now(), list: out };
  return out;
}
/** Looks a template up in the list (the name is never joined into a path before it matched a real folder). */
export async function findTemplate(slug: string) { return (await listTemplates()).find((t) => t.slug === slug) ?? null; }

/** Every file of the template (except template.json), paths relative to the website root. */
export async function templateFiles(t: Template): Promise<{ path: string; content: Buffer }[]> {
  if (t.recipe) return recipeFiles(t.recipe).map((f) => ({ path: f.path, content: Buffer.from(f.content) }));
  const base = path.join(ROOT, t.category, t.slug); const out: { path: string; content: Buffer }[] = [];
  const walk = async (rel: string) => {
    for (const e of await readdir(path.join(base, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(r);
      else if (e.isFile() && r !== "template.json") out.push({ path: r, content: await readFile(path.join(base, r)) });
    }
  };
  await walk(""); return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const lines = (v: string) => v.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** Checks the client's answers against the template's questions; empty answers get the default. */
export function buildAnswers(t: Template, input: Record<string, string>, siteName: string) {
  const vars: Record<string, string> = { site_name: siteName, year: String(new Date().getFullYear()) };
  const missing: string[] = [];
  for (const q of t.questions) {
    const clean = (input[q.key] ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
    let v = clean || q.default;
    if (q.type === "color" && !/^#[0-9a-f]{6}$/i.test(v)) v = /^#[0-9a-f]{6}$/i.test(q.default) ? q.default : "#2563eb";
    if (q.type === "text") v = v.replace(/\s+/g, " ").slice(0, 200);
    if (!v && q.required) missing.push(q.label);
    vars[q.key] = v;
  }
  return { vars, missing };
}

export function render(src: string, vars: Record<string, string>) {
  const looped = src.replace(/\{\{#each ([a-z][a-z0-9_]*)\}\}([\s\S]*?)\{\{\/each\}\}/g, (_m, k: string, body: string) =>
    lines(vars[k] ?? "").map((item) => body.replace(/\{\{this\}\}/g, esc(item))).join(""));
  return looped.replace(/\{\{([a-z][a-z0-9_]*)\}\}/g, (m, k: string) => (k in vars ? esc(vars[k]) : m));
}

/** The website's files with every answer filled in (pictures and other binary files are copied as they are). */
export async function generateFiles(t: Template, vars: Record<string, string>) {
  return (await templateFiles(t)).map((f) => ({ path: f.path, content: TEXT.test(f.path) ? Buffer.from(render(f.content.toString("utf8"), vars)) : f.content }));
}

/** One file of a template with the answers filled in (for the gallery preview). The path from the address is only compared with the
    template's real file list, never joined into a path. */
export async function generateOne(t: Template, vars: Record<string, string>, rel: string) {
  if (t.recipe) { const f = recipeFiles(t.recipe).find((x) => x.path === rel); return f ? Buffer.from(render(f.content, vars)) : null; }
  const base = path.join(ROOT, t.category, t.slug); const all: string[] = [];
  const walk = async (r: string) => { for (const e of await readdir(path.join(base, r), { withFileTypes: true })) { const x = r ? `${r}/${e.name}` : e.name; if (e.isDirectory()) await walk(x); else if (e.isFile()) all.push(x); } };
  await walk("");
  const hit = all.find((f) => f === rel && f !== "template.json"); if (!hit) return null;
  const buf = await readFile(path.join(base, hit));
  return TEXT.test(hit) ? Buffer.from(render(buf.toString("utf8"), vars)) : buf;
}
