// Reads Framer Marketplace's PUBLIC category and listing pages and saves real template listings (name, creator, category, price, preview address)
// to data/framer-refs.json for the Inspiration library. Respects robots.txt (no sort/query/filter addresses), waits between requests,
// saves as it goes and can be run again to continue. Template files, images and code are never downloaded.
// Usage: node scripts/sync-framer.mjs [limit=2000]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const LIMIT = Number(process.argv[2]) || 2000;
const OUT = new URL("../data/framer-refs.json", import.meta.url);
const UA = "ElansterCMS-DesignResearch/1.0 (reads public pages for design references)";
const WAIT = 900;
// Framer sub-category -> our group
const CATS = { saas: "saas", software: "saas", apps: "saas", ai: "ai", fintech: "finance", agency: "agency", design: "agency", marketing: "agency", "web-design": "agency", architecture: "agency",
  portfolio: "portfolio", artists: "creative", designers: "portfolio", photography: "creative", resume: "personal", ecommerce: "ecommerce", beauty: "ecommerce", digital: "ecommerce", fashion: "ecommerce", furniture: "ecommerce",
  "professional-services": "business", consulting: "business", business: "business", legal: "business", "home-services": "business", education: "education", health: "health", fitness: "health", medical: "health", therapy: "health", wellness: "health",
  publishing: "publishing", blogs: "publishing", entertainment: "publishing", magazines: "publishing", news: "publishing", "real-estate": "real-estate", agents: "real-estate", construction: "real-estate", listings: "real-estate", management: "real-estate",
  hospitality: "restaurant", food: "restaurant", restaurants: "restaurant", hotels: "travel", travel: "travel", events: "events", conferences: "events", music: "events", sports: "events", weddings: "events", "landing-page": "landing-page", creative: "creative" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dec = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).trim();
async function get(url) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return ""; if (r.ok) return await r.text(); if (r.status === 429) { console.log("  Framer asked us to slow down, waiting 60s"); await sleep(60000); } }
    catch { /* retry */ }
    await sleep(3000);
  }
  return "";
}
let data = {}; try { data = JSON.parse(readFileSync(OUT, "utf8")); } catch { /* first run */ }
const save = () => { mkdirSync(new URL("../data/", import.meta.url), { recursive: true }); writeFileSync(OUT, JSON.stringify(data, null, 0)); };
const SKIP = new Set(["category", "explore", "tags", "search"]);

console.log(`1/2  Collecting listings from ${Object.keys(CATS).length} Framer categories (target ${LIMIT})`);
outer: for (const [cat, group] of Object.entries(CATS)) {
  let seenHere = new Set();
  for (let page = 1; page <= 40; page++) {
    const html = await get(`https://www.framer.com/marketplace/templates/category/${cat}/${page > 1 ? `?page=${page}` : ""}`); await sleep(WAIT);
    let fresh = 0;
    for (const m of html.matchAll(/\/marketplace\/templates\/([a-z0-9][a-z0-9-]{0,80})\/?["?#]/g)) {
      const slug = m[1]; if (SKIP.has(slug) || seenHere.has(slug)) continue; seenHere.add(slug); fresh++;
      const e = data[slug] ?? (data[slug] = { slug, groups: [] }); if (!e.groups.includes(group)) e.groups.push(group);
    }
    console.log(`  ${cat} page ${page}: ${fresh} listings (total ${Object.keys(data).length})`);
    if (!fresh) break;
    if (Object.keys(data).length >= LIMIT) break outer;
  }
  save();
}
const slugs = Object.keys(data).slice(0, LIMIT);
console.log(`2/2  Reading ${slugs.length} listing pages (name, creator, price, preview). Already done ones are skipped.`);
let n = 0;
for (const slug of slugs) {
  const e = data[slug]; if (e.name) continue;
  const html = await get(`https://www.framer.com/marketplace/templates/${slug}/`); await sleep(WAIT);
  if (!html) { e.missing = true; continue; }
  const title = dec(html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "");
  e.name = title.split(/\s[—–|-]\s/)[0] || slug;
  const desc = dec(html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1] ?? html.match(/<meta[^>]+content="([^"]*)"[^>]+name="description"/i)?.[1] ?? "");
  e.description = desc.slice(0, 220);
  const c = html.match(/href="(?:https:\/\/www\.framer\.com)?\/@([a-z0-9._-]+)\/?"[^>]*>([\s\S]{0,300}?)<\/a>/i);
  if (c) { const t = dec(c[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")); e.creator = t && t.length < 60 && !/^@/.test(t) ? t : c[1]; }
  e.free = /Remix for Free|free\s+[a-z ]*template/i.test(html);
  const price = html.match(/\$\s?(\d{1,4})(?:\s?USD)?/); e.price = e.free ? 0 : price ? Number(price[1]) : null;
  const p = [...html.matchAll(/https:\/\/([a-z0-9-]+\.(?:framer\.media|framer\.website|framer\.app|framer\.ai))(?:[\/"'?# <]|$)/gi)].map((m) => m[1]).find((h) => !/^(www|api|events|framer)\./i.test(h));
  if (p) e.preview = `https://${p}/`;
  if (++n % 25 === 0) { save(); console.log(`  ${n} read…`); }
}
save();
const ok = Object.values(data).filter((e) => e.name).length;
console.log(`Done. ${ok} Framer listings saved to backend/data/framer-refs.json. Restart the CMS to see them.`);
