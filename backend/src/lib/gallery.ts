import { and, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { listTemplates, type Template } from "./templates";

export type Sort = "trending" | "best" | "recent" | "name" | "price-low" | "price-high";
export const light = (t: Template) => ({ slug: t.slug, name: t.name, category: t.category, creator: t.creator, description: t.description, style: t.style, price: t.price, added: t.added, tags: t.tags });

/** Real activity per template. If the table is not there yet (db:update not run) the gallery still works without it. */
async function activity() {
  const since = new Date(Date.now() - 14 * 86_400_000);
  try {
    const rows = await db.select({ slug: schema.templateEvents.slug, type: schema.templateEvents.type, n: sql<number>`count(*)::int`, recent: sql<number>`count(*) filter (where ${schema.templateEvents.createdAt} >= ${since})::int` })
      .from(schema.templateEvents).groupBy(schema.templateEvents.slug, schema.templateEvents.type);
    const m = new Map<string, { total: number; recent: number }>();
    for (const r of rows) { const w = r.type === "use" ? 5 : 1; const x = m.get(r.slug) ?? { total: 0, recent: 0 }; x.total += r.n * w; x.recent += r.recent * w; m.set(r.slug, x); }
    return m;
  } catch { return new Map<string, { total: number; recent: number }>(); }
}
void and; void gte;

export async function search(p: { q: string; category: string; style: string; price: string; sort: Sort; page: number; limit: number }) {
  const all = await listTemplates(); const act = await activity();
  const q = p.q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (t: Template) => `${t.name} ${t.creator} ${t.category.replace(/-/g, " ")} ${t.style} ${t.tags.join(" ")} ${t.description}`.toLowerCase();
  const byFacet = (skip: "category" | "style" | "") => all.filter((t) => q.every((w) => hay(t).includes(w)) && (skip === "category" || !p.category || t.category === p.category) && (skip === "style" || !p.style || t.style === p.style)
    && (p.price === "free" ? t.price === 0 : p.price === "paid" ? t.price > 0 : true));
  const rows = byFacet("");
  const count = (list: Template[], k: "category" | "style") => { const m: Record<string, number> = {}; for (const t of list) m[t[k]] = (m[t[k]] ?? 0) + 1; return m; };
  const trend = (t: Template) => (act.get(t.slug)?.recent ?? 0) * 10 + t.score / 10; const best = (t: Template) => (act.get(t.slug)?.total ?? 0) * 10 + t.score;
  const cmp: Record<Sort, (a: Template, b: Template) => number> = {
    trending: (a, b) => trend(b) - trend(a), best: (a, b) => best(b) - best(a), recent: (a, b) => b.added.localeCompare(a.added) || a.slug.localeCompare(b.slug),
    name: (a, b) => a.name.localeCompare(b.name), "price-low": (a, b) => a.price - b.price || best(b) - best(a), "price-high": (a, b) => b.price - a.price || best(b) - best(a),
  };
  rows.sort(cmp[p.sort] ?? cmp.trending);
  const total = rows.length, start = (p.page - 1) * p.limit;
  return { total, page: p.page, items: rows.slice(start, start + p.limit).map(light), categories: count(byFacet("category"), "category"), styles: count(byFacet("style"), "style"), overall: all.length };
}

/** The marketplace home page: every section is a slice of the real catalogue (nothing is invented). */
export async function home() {
  const all = await listTemplates(); const act = await activity();
  const trend = (t: Template) => (act.get(t.slug)?.recent ?? 0) * 10 + t.score / 10; const best = (t: Template) => (act.get(t.slug)?.total ?? 0) * 10 + t.score;
  const top = (list: Template[], f: (a: Template, b: Template) => number, n = 8) => [...list].sort(f).slice(0, n).map(light);
  const cats = new Map<string, { count: number; sample: Template }>(); const creators = new Map<string, { count: number; cats: Set<string> }>();
  for (const t of all) { const c = cats.get(t.category); if (!c) cats.set(t.category, { count: 1, sample: t }); else { c.count++; if (best(t) > best(c.sample)) c.sample = t; }
    const k = creators.get(t.creator) ?? { count: 0, cats: new Set() }; k.count++; k.cats.add(t.category); creators.set(t.creator, k); }
  return {
    total: all.length, free: all.filter((t) => t.price === 0).length, premium: all.filter((t) => t.price > 0).length,
    trending: top(all, (a, b) => trend(b) - trend(a)), popular: top(all, (a, b) => best(b) - best(a)), recent: top(all, (a, b) => b.added.localeCompare(a.added) || a.slug.localeCompare(b.slug)),
    freeList: top(all.filter((t) => t.price === 0), (a, b) => best(b) - best(a)), premiumList: top(all.filter((t) => t.price > 0), (a, b) => best(b) - best(a)),
    categories: [...cats].map(([slug, c]) => ({ slug, count: c.count, sample: c.sample.slug })).sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug)),
    creators: [...creators].map(([name, c]) => ({ name, count: c.count, categories: c.cats.size })).sort((a, b) => b.count - a.count),
  };
}
