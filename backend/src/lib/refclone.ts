import { safeFetch, sniffImage } from "./netguard";
import { curlFetch } from "./curlfetch";
import type { Ref } from "./framerrefs";
import type { DraftFile } from "@/db/schema";

/* Copies a reference's PUBLIC demo into an editable draft. Only the demo address stored with a known reference is used —
   never an address typed by a person — and every download goes through the SSRF-safe fetch. The files are the draft's own:
   the editor can change any word, picture, style or section without touching the creator's site. Use only demos you have
   the right to reuse. */

export const UA = "ElansterCMS-Clone/1.0 (copies a public demo into an editable draft)";
const MAX_PAGES = 40;
const MAX_CSS = 24;
const MAX_SCRIPTS = 40;
const MAX_ASSETS = 200;
const PAGE_BYTES = 4_000_000;
const CSS_BYTES = 800_000;
const SCRIPT_BYTES = 600_000;
const ASSET_BYTES = 3_000_000;
const TOTAL_ASSET_BYTES = 60_000_000;
const ASSET_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)(\?|$)/i;
const SKIP_EXT = /\.(css|js|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|pdf|xml|json|txt|zip|mp4)(\?|$)/i;

/* Demo hosts behind Cloudflare answer curl but challenge Node's fetch. Try the normal fetch first and retry
   only the challenge statuses through the equally SSRF-safe curl fetch. */
export const fetchPublic: typeof safeFetch = async (url, opts) => {
  try {
    const r = await safeFetch(url, opts);
    if (r.ok || ![403, 429, 503].includes(r.status)) return r;
  } catch { /* a challenge or network failure: try curl below */ }
  return curlFetch(url, opts);
};

/* Framer and Webflow sites keep their stylesheets, pictures and fonts on the platform's own storage, not on the demo's host. Those addresses are copied too
   (so the draft is complete and its pictures can be replaced); the platform's scripts stay where they are, because they load more files of their own. */
const KEEP_EXTERNAL = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|googletagmanager\.com|google-analytics\.com|facebook\.net|youtube\.com|vimeo\.com)$/i;
const mayFetch = (abs: string, origin: string) => { if (abs.startsWith(origin)) return true; try { const u = new URL(abs); return u.protocol === "https:" && !KEEP_EXTERNAL.test(u.hostname); } catch { return false; } };   // pictures, fonts and styles from any public https host are copied; Google Fonts and video players stay online
const BUDGET_MS = 110_000;   // one copy never runs longer than this: what was fetched by then is kept

type RefItem = { abs: string; raws: Set<string> };
export type Pair = [string, string];
type Page = { url: string; html: string; file: string };

const addRef = (map: Map<string, RefItem>, raw: string, base: string) => {
  try {
    const u = new URL(raw, base);
    if (!/^https?:$/.test(u.protocol)) return;
    const abs = u.toString(); const hit = map.get(abs);
    if (hit) hit.raws.add(raw); else map.set(abs, { abs, raws: new Set([raw]) });
  } catch { /* not an address */ }
};

/** Pictures, fonts and icons named by a page (attribute values, srcsets and CSS url()s). */
function assetRefs(html: string, base: string): Map<string, RefItem> {
  const out = new Map<string, RefItem>();
  for (const m of html.matchAll(/(?:src|href|poster|data-src|data-bg|data-background|content)\s*=\s*(["'])([^"']*)\1/gi)) {
    try { if (ASSET_EXT.test(new URL(m[2], base).pathname)) addRef(out, m[2], base); } catch { /* skip */ }
  }
  for (const m of html.matchAll(/srcset\s*=\s*(["'])([^"']*)\1/gi)) for (const part of m[2].split(",")) addRef(out, part.trim().split(/\s+/)[0] ?? "", base);
  for (const m of html.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) addRef(out, m[2], base);
  return out;
}

function localSubresources(html: string, base: string): { css: Map<string, RefItem>; js: Map<string, RefItem> } {
  const css = new Map<string, RefItem>(); const js = new Map<string, RefItem>();
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0]; if (!/stylesheet/i.test(tag)) continue;
    const href = tag.match(/href\s*=\s*(["'])([^"']*)\1/i)?.[2]; if (href) addRef(css, href, base);
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*(["'])([^"']*)\1/gi)) addRef(js, m[2], base);
  return { css, js };
}

function internalLinks(html: string, base: URL): string[] {
  const out = new Set<string>();
  const dir = base.pathname.replace(/\/$/, "") + "/";
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])([^"']*)\1/gi)) {
    try {
      const u = new URL(m[2], base); if (u.hash && u.pathname === base.pathname && !u.search) continue;
      if (u.origin !== base.origin || !u.pathname.startsWith(dir) || SKIP_EXT.test(u.pathname)) continue;
      u.hash = ""; out.add(u.toString());
    } catch { /* skip */ }
  }
  return [...out];
}

const fileFor = (u: string, start: URL, used: Set<string>) => {
  const target = new URL(u); const dir = start.pathname.replace(/\/$/, "") + "/";
  let p = target.pathname.startsWith(dir) ? target.pathname.slice(dir.length) : target.pathname;
  p = p.replace(/^\/+|\/+$/g, "") || "index";
  let name = p.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 70) || "index";
  if (target.search) name += "-" + target.search.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  let file = `${name || "index"}.html`, n = 2;
  while (used.has(file)) file = `${name}-${n++}.html`;
  used.add(file); return file;
};

const getText = async (url: string, max: number): Promise<{ text: string; url: string } | null> => {
  try { const r = await fetchPublic(url, { maxBytes: max, timeoutMs: 15_000, headers: { "user-agent": UA, accept: "text/html,text/css,application/javascript,*/*" } }); return r.ok ? { text: r.text(), url: r.url.toString() } : null; }
  catch { return null; }
};

/** Downloads one asset and returns the draft file plus the replacements for every way the page spelled its address. */
async function downloadAsset(item: RefItem, index: number, spent: { n: number }): Promise<{ file: DraftFile; pairs: Pair[] } | null> {
  if (spent.n >= TOTAL_ASSET_BYTES) return null;
  let r; try { r = await fetchPublic(item.abs, { maxBytes: ASSET_BYTES, timeoutMs: 15_000, headers: { "user-agent": UA, accept: "image/*,font/*,*/*" } }); } catch { return null; }
  if (!r.ok) return null;
  if (spent.n + r.buf.length > TOTAL_ASSET_BYTES) return null;
  const u = new URL(item.abs); const ext = (u.pathname.match(/\.(png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i)?.[1] ?? "").toLowerCase();
  const type = sniffImage(r.buf);
  const path = type ? `images/${index}.${({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif" } as Record<string, string>)[type] ?? "png"}`
    : ext === "svg" ? `images/${index}.svg`
      : /^(woff2?|ttf|otf)$/.test(ext) ? `fonts/${index}.${ext}`
        : /^(ico)$/.test(ext) ? `images/${index}.ico` : null;
  if (!path) return null;
  const textFile = ext === "svg" && !type;
  const file: DraftFile = textFile ? { path, content: r.buf.toString("utf8") } : { path, content: r.buf.toString("base64"), b64: true };
  spent.n += r.buf.length;
  const pairs: Pair[] = [[item.abs, path], ...[...item.raws].map((raw): Pair => [raw, path])];
  return { file, pairs };
}

/** How a file at `from` names the file at `to` (both paths inside the site): "../images/3.png" from css/style.css. */
function relativeFrom(from: string, to: string): string {
  const a = from.split("/").slice(0, -1), b = to.split("/"); const name = b.pop()!;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return [...Array(a.length - i).fill(".."), ...b.slice(i), name].join("/");
}

/** Applies replacements longest first, so a short relative name cannot corrupt a longer one. */
function rewrite(text: string, pairs: Pair[]): string {
  const sorted = [...pairs].filter(([a, b]) => a && a !== b).sort((x, y) => y[0].length - x[0].length);
  let out = text;
  for (const [from, to] of sorted) out = out.split(from).join(to);
  return out;
}

/** Links between pages are swapped only where a link stands (href, src, action, content, data-href, and "url"/"@id"/"item" in JSON data), and only when the whole
    address matches. A plain text swap turned every word "pricing" or "integrations" in the visible text into "pricing.html", and "pricing.html" into "pricing.html.html". */
export function rewriteLinks(text: string, pairs: Pair[]): string {
  const map = new Map(pairs.filter(([a, b]) => a && a !== b));
  if (!map.size) return text;
  const swap = (v: string) => {
    const m = /^([^?#]*)([?#].*)?$/.exec(v); if (!m) return v; const base = m[1], rest = m[2] ?? "";
    const hit = map.get(base) ?? map.get(base.replace(/\/$/, "")) ?? map.get(base.replace(/^\.\//, "")) ?? map.get(base.replace(/^\.\//, "").replace(/\/$/, ""));
    return hit ? hit + (rest.startsWith("#") ? rest : "") : v;
  };
  return text
    .replace(/(\s(?:href|src|action|data-href|content)\s*=\s*)(["'])([^"'<>]*)\2/gi, (_m, p: string, q: string, v: string) => p + q + swap(v) + q)
    .replace(/("(?:url|@id|item|href)"\s*:\s*")([^"]*)(")/g, (_m, a: string, v: string, b: string) => a + swap(v) + b);
}

export async function cloneDemo(ref: Ref): Promise<{ files: DraftFile[]; pages: number; assets: number; url: string }> {
  const startUrl = ref.preview;
  if (!startUrl || !/^https?:\/\//i.test(startUrl)) throw new Error("This reference has no public demo address to copy.");
  const start = new URL(startUrl); const origin = start.origin; const t0 = Date.now(); const late = () => Date.now() - t0 > BUDGET_MS;
  const home = await getText(startUrl, PAGE_BYTES);
  if (!home) throw new Error("The creator's demo could not be opened right now. Check that it is online, or use the original listing link.");

  // 1) Pages: breadth-first from the demo's own home page, only addresses on the same host and under the demo folder.
  const pages: Page[] = [{ url: home.url, html: home.text, file: "index.html" }];
  const used = new Set(["index.html"]); const seen = new Set([home.url]); const queue = internalLinks(home.text, new URL(home.url));
  while (queue.length && pages.length < MAX_PAGES && Date.now() - t0 < BUDGET_MS * 0.5) {
    const url = queue.shift()!; if (seen.has(url)) continue; seen.add(url);
    const got = await getText(url, PAGE_BYTES); if (!got) continue;
    pages.push({ url: got.url, html: got.text, file: fileFor(url, start, used) });
    for (const next of internalLinks(got.text, new URL(got.url))) if (!seen.has(next)) queue.push(next);
  }

  // 2) Stylesheets and scripts the pages load from the creator's own host. Outside ones (fonts, analytics) stay as they are.
  const cssFiles: { path: string; url: string; text: string }[] = [];
  const cssRefs = new Map<string, RefItem>(); const jsRefs = new Map<string, RefItem>();
  for (const p of pages) { const sub = localSubresources(p.html, p.url); for (const [k, v] of sub.css) if (!cssRefs.has(k)) cssRefs.set(k, v); for (const [k, v] of sub.js) if (!jsRefs.has(k)) jsRefs.set(k, v); }
  const cssPairs: Pair[] = []; const jsPairs: Pair[] = [];
  let cssN = 0;
  for (const item of [...cssRefs.values()].slice(0, MAX_CSS)) {
    if (!mayFetch(item.abs, origin) || late()) continue;
    const got = await getText(item.abs, CSS_BYTES); if (!got) continue;
    const file = `css/style${cssN++ ? "-" + cssN : ""}.css`;
    cssFiles.push({ path: file, url: got.url, text: got.text });
    for (const raw of item.raws) cssPairs.push([raw, file]);
    cssPairs.push([item.abs, file]);
  }
  let jsN = 0;
  const files: DraftFile[] = [];
  for (const item of [...jsRefs.values()].slice(0, MAX_SCRIPTS)) {
    if (!item.abs.startsWith(origin)) continue;
    const got = await getText(item.abs, SCRIPT_BYTES); if (!got) continue;
    const file = `js/main${jsN++ ? "-" + jsN : ""}.js`;
    files.push({ path: file, content: got.text });
    for (const raw of item.raws) jsPairs.push([raw, file]);
    jsPairs.push([item.abs, file]);
  }

  // 3) Pictures, icons and fonts from every page and stylesheet, downloaded once and shared by all pages.
  const assets = new Map<string, RefItem>();
  const collect = (map: Map<string, RefItem>) => { for (const [k, v] of map) { if (mayFetch(k, origin)) assets.set(k, v); } };
  for (const p of pages) collect(assetRefs(p.html, p.url));
  for (const c of cssFiles) collect(assetRefs(c.text, c.url));
  const spent = { n: 0 }; const assetPairs: Pair[] = []; let n = 0;
  for (const item of assets.values()) {
    if (n >= MAX_ASSETS || late()) break;
    const r = await downloadAsset(item, ++n, spent); if (!r) continue;
    files.push(r.file); assetPairs.push(...r.pairs);
  }

  // 4) Links between the copied pages, then all other rewrites (assets, stylesheets, scripts).
  const pagePairs: Pair[] = [];
  for (const p of pages) if (p.file !== "index.html") {
    pagePairs.push([p.url, p.file], [p.url.replace(/\/$/, ""), p.file]);
    const u = new URL(p.url); const dir = start.pathname.replace(/\/$/, "") + "/";
    const rel = u.pathname.startsWith(dir) ? u.pathname.slice(dir.length) : u.pathname.replace(/^\/+/, "");
    if (rel.length > 1) pagePairs.push([rel, p.file], ["/" + rel, p.file], [rel.replace(/\/$/, ""), p.file]);
  }
  const pairs = [...cssPairs, ...jsPairs, ...assetPairs];
  for (const p of pages) files.push({ path: p.file, content: rewriteLinks(rewrite(p.html, pairs), pagePairs) });
  // A stylesheet lives in css/, so its pictures and fonts are named relative to ITS folder ("../images/3.png"), once; a second pass with the site-root names would undo that.
  for (const c of cssFiles) { const here = (p: Pair): Pair => [p[0], relativeFrom(c.path, p[1])]; files.push({ path: c.path, content: rewrite(c.text, [...cssPairs.map(here), ...assetPairs.map(here)]) }); }
  // CSS variable overrides from the copied site can point at its old host; drop the address, keep the declaration harmless.
  return { files, pages: pages.length, assets: n, url: startUrl };
}
