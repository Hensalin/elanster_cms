import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { z } from "zod";
import type { DraftFile } from "@/db/schema";
import type { briefSchema } from "./aibrief";
import { homePath, relHref, resolveLink, writeMeta } from "./pagemanager";
import { replaceImage } from "./draftassets";

/* Makes a copied reference site the client's own, beyond its words: the menu no longer lists pages the copy does not have, the reference's name is replaced by the
   client's everywhere (titles, descriptions, alt texts), the logo becomes the client's logo or the client's name set in type, the share picture and icon of the
   reference are dropped, and the brand colour can replace the reference's main colour across the styles. */

type Brief = z.infer<typeof briefSchema>;
const isEl = (n: AnyNode): n is Element => n.type === "tag";
const pos = (n: AnyNode) => n as unknown as { startIndex: number | null; endIndex: number | null };
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cut = (html: string, ranges: { start: number; end: number }[]) => {
  // an entry inside a bigger removed range (a menu item inside a drop-down that goes) needs no cut of its own
  const outer = ranges.filter((r) => !ranges.some((o) => o !== r && o.start <= r.start && o.end >= r.end && (o.start < r.start || o.end > r.end)));
  let out = html;
  for (const r of [...outer].sort((a, b) => b.start - a.start)) out = out.slice(0, r.start).replace(/[ \t]*$/, "") + out.slice(r.end).replace(/^[ \t]*\r?\n/, "");
  return out;
};

/** The menu lists only pages the copy has: entries that lead to a page that does not exist go, and a drop-down left with no entries becomes a plain item. */
export function tidyMenu(files: DraftFile[]): { files: DraftFile[]; removed: number } {
  const have = new Set(files.map((f) => f.path)); let removed = 0;
  const out = files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const doc = parseDocument(f.content, { withStartIndices: true, withEndIndices: true });
    const holders: Element[] = []; const find = (ns: AnyNode[], name: string) => { for (const n of ns) { if (!isEl(n)) continue; if (n.name === name) holders.push(n); else find(n.children, name); } };
    find(doc.children, "nav"); if (!holders.length) find(doc.children, "header");
    const kill: { start: number; end: number }[] = []; const dead = new Set<Element>();
    const deadLink = (a: Element) => { const h = a.attribs.href; if (h === undefined) return false; const t = resolveLink(f.path, h, have); return !!t && !have.has(t) && (/\.html?$/i.test(t) || !/\.[a-z0-9]{2,5}$/i.test(t.split("/").pop()!)); };
    const visit = (n: AnyNode) => {
      if (!isEl(n)) return;
      if (n.name === "a" && deadLink(n)) { const li = n.parent && isEl(n.parent as AnyNode) && (n.parent as Element).name === "li" ? (n.parent as Element) : null; dead.add(li ?? n); return; }
      n.children.forEach(visit);
    };
    holders.forEach(visit);
    // a drop-down whose entries are all gone goes too
    const lists = new Set<Element>(); const collect = (n: AnyNode) => { if (!isEl(n)) return; if (n.name === "ul") lists.add(n); n.children.forEach(collect); }; holders.forEach(collect);
    for (const ul of lists) { const items = ul.children.filter(isEl).filter((c) => c.name === "li"); if (items.length && items.every((li) => dead.has(li) || [...dead].some((d) => { let p: Element | null = li; while (p) { if (p === d) return true; p = p.parent as Element | null; } return false; }))) dead.add(ul); }
    for (const d of dead) { const p = pos(d); if (p.startIndex != null && p.endIndex != null) kill.push({ start: p.startIndex, end: p.endIndex + 1 }); }
    if (!kill.length) return f;
    removed += kill.length; return { ...f, content: cut(f.content, kill) };
  });
  return { files: out, removed };
}

const coreName = (ref: string) => (ref.split(/\s[-–—|:]\s/)[0] ?? ref).replace(/\b(church|religion|html|template|wordpress|theme|website|webflow|framer)\b/gi, "").replace(/\s+/g, " ").trim();
const LOGO_HINT = /(^|[\s_./-])(logo|brand|navbar-brand|site-title|footer-logo|header-logo)([\s_./-]|$)/i;

/** The reference's name becomes the client's; logos, icon, share picture and titles follow. Returns what it changed. */
export function brandSwap(files: DraftFile[], brief: Brief, o: { refName?: string; creator?: string; keepLogo?: boolean; logo?: { name: string; type: "image/png" | "image/jpeg" | "image/webp"; b64: string } }): { files: DraftFile[]; notes: string[] } {
  const notes: string[] = []; let cur = files; const name = flat(brief.name);
  const core = o.refName ? coreName(o.refName) : ""; const re = core.length >= 4 ? new RegExp(`\\b${core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi") : null;
  const cre = o.creator && o.creator.replace(/[^a-z0-9]/gi, "").length >= 5 ? new RegExp(o.creator.replace(/\s+/g, "").replace(/themes?$/i, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  const homeFile = cur.find((f) => !f.b64 && /^index\.html?$/i.test(f.path))?.path ?? "index.html";
  // 1) logos (skipped when repairing a draft whose logo the client already set)
  if (!o.keepLogo) {
  const logoPaths: string[] = [];
  cur = cur.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const doc = parseDocument(f.content, { withStartIndices: true, withEndIndices: true }); const swaps: { start: number; end: number; text: string }[] = [];
    // a row of 3+ pictures (a strip of customer or partner logos) is not the site's own logo, even when each says "logo"
    const imgs = (n: AnyNode): number => (!isEl(n) ? 0 : n.name === "img" ? 1 : n.children.reduce((s, c) => s + imgs(c), 0));
    const inStrip = (n: Element) => { let p = n.parent as Element | null; for (let i = 0; i < 4 && p && isEl(p as AnyNode); i++, p = p.parent as Element | null) { if (/^(header|nav|body|main|html)$/.test(p.name) || /\b(nav|navigation|header)\b/i.test(p.attribs?.["data-framer-name"] ?? "")) return false; if (/ticker-item/.test(p.attribs?.class ?? "") || imgs(p) >= 3) return true; } return false; };
    // the alt text IS the name ("Accrue", "FlowDesk logo"); a description that only mentions it ("The FlowDesk app showing…") is a product picture, not the logo
    const ownName = (alt: string) => { const a = flat(alt).toLowerCase().replace(/\s*\b(logo|logotype|wordmark|home)\b\s*/g, " ").trim(); return !!a && ((core.length >= 3 && a === core.toLowerCase()) || a === name.toLowerCase()); };
    const walk = (n: AnyNode, inHeader: boolean, first: { v: boolean }) => {
      if (!isEl(n)) return;
      const cls = `${n.attribs.class ?? ""} ${n.attribs.id ?? ""}`;
      const here = inHeader || n.name === "header" || n.name === "footer" || n.name === "nav" || /\b(nav|navigation|header|footer)\b/i.test(n.attribs["data-framer-name"] ?? "") || LOGO_HINT.test(cls);
      if (n.name === "img") {
        const src = n.attribs.src ?? ""; const hint = (LOGO_HINT.test(`${src} ${n.attribs.alt ?? ""} ${cls}`) || ownName(n.attribs.alt ?? "") || (n.parent && isEl(n.parent as AnyNode) && LOGO_HINT.test(`${(n.parent as Element).attribs.class ?? ""}`))) && !inStrip(n);
        if (hint || (here && first.v && !inStrip(n) && !!(n.parent as Element | null) && /^(a|div)$/.test((n.parent as Element).name))) {
          first.v = false;
          if (o.logo) { if (src && !/^(https?:|data:)/i.test(src)) logoPaths.push(src); }
          else { const p = pos(n); if (p.startIndex != null) { const end = (p.endIndex ?? (f.content.indexOf(">", p.startIndex))) + 1; swaps.push({ start: p.startIndex, end, text: `<span class="brand-wordmark" style="font-weight:700;font-size:1.5rem;line-height:1.1;letter-spacing:-.01em;color:inherit;white-space:nowrap">${esc(name)}</span>` }); } }
        }
        return;
      }
      n.children.forEach((c) => walk(c, here, first));
    };
    doc.children.forEach((c) => walk(c, false, { v: true }));
    if (!swaps.length) return f;
    let html = f.content; for (const s of swaps.sort((a, b) => b.start - a.start)) html = html.slice(0, s.start) + s.text + html.slice(s.end);
    return { ...f, content: html };
  });
  if (o.logo) { const seen = new Set<string>(); for (const src of logoPaths) { const page = cur.find((f) => !f.b64 && /\.html?$/i.test(f.path)); const target = resolveLink(page?.path ?? "index.html", src, new Set(cur.map((f) => f.path))); if (!target || seen.has(target) || !cur.some((f) => f.path === target)) continue; seen.add(target); const r = replaceImage(cur, target, { name: "logo", type: o.logo.type, b64: o.logo.b64 }); if (r.ok) cur = r.files; } }
  else notes.push(`The logo is your name set in type, because no logo file was given. Click it to restyle it, or upload a logo picture.`);

  }
  // 2) names, titles, descriptions, icon and share picture on every page
  const first = (s: string) => flat(s).split(/(?<=[.!?])\s/)[0]?.slice(0, 155) ?? "";
  cur = cur.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    let html = f.content;
    if (re) html = html.replace(/(>)([^<]+)(<)/g, (_m, a: string, t: string, b: string) => a + t.replace(re, name) + b).replace(/(\s(?:alt|title|aria-label|content)\s*=\s*)(["'])([^"']*)\2/gi, (_m, p: string, q: string, v: string) => p + q + v.replace(re, name) + q);
    // the template maker's credit links and mentions go: a link to their site leads to this site's home page instead
    if (cre) html = html.replace(/(\shref\s*=\s*)(["'])([^"']*)\2/gi, (m, p: string, q: string, v: string) => (/^https?:\/\//i.test(v) && cre.test(v) ? `${p}${q}${relHref(f.path, homeFile)}${q}` : m)).replace(/(>)([^<]+)(<)/g, (_m, a: string, t: string, b2: string) => a + t.replace(new RegExp(cre.source + "\\w*", "gi"), name) + b2);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]; const heading = flat((h1 ?? "").replace(/<[^>]+>/g, "")).slice(0, 60);
    const isHome = f.path === "index.html"; const label = isHome ? "" : heading;
    html = writeMeta(html, { title: isHome ? `${name}${brief.address ? ` | ${brief.address.split(",").slice(-2).join(",").trim()}` : ""}`.slice(0, 70) : `${label || f.path.replace(/\.html?$/, "")} | ${name}`.slice(0, 70), description: isHome ? first(brief.about) : `${label || name}${label ? ` at ${name}` : ""}${brief.address ? `, ${brief.address}` : ""}.`.slice(0, 155), ogImage: "" });
    html = html.replace(/<meta\b[^>]*name=["'](?:author|generator)["'][^>]*>\s*/gi, "").replace(/<meta\b[^>]*property=["']og:(?:url|site_name)["'][^>]*>\s*/gi, "").replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, "");
    if (!o.logo) html = html.replace(/<link\b(?=[^>]*rel=["'](?:shortcut )?icon["'])[^>]*>\s*/gi, "");
    return html === f.content ? f : { ...f, content: html };
  });
  return { files: cur, notes };
}

/** The reference's main (most used saturated) colour, or null when the site keeps no plain hex colours. */
export function mainAccent(files: DraftFile[]): string | null {
  const norm = (c: string) => { const m = c.toLowerCase().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/); if (!m) return null; const h = m[1]; return "#" + (h.length === 3 ? h.split("").map((x) => x + x).join("") : h); };
  const sat = (h: string) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
  const lum = (h: string) => (parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11) / 255;
  // the motion kit and vendor styles are not the site's design, and a var(--accent,#2563eb) fallback is never shown when the variable is set:
  // counting them named the kit's default blue as the main accent of a brown site
  const text = files.filter((f) => !f.b64 && /\.(css|html?)$/i.test(f.path) && !/^css\/kit\.css$|(^|\/)vendor\//i.test(f.path));
  const count = new Map<string, number>();
  for (const f of text) for (const m of f.content.replace(/var\(\s*--[\w-]+\s*,\s*#[0-9a-fA-F]{3,6}\s*\)/g, "var()").matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)) { const c = norm(m[0]); if (c) count.set(c, (count.get(c) ?? 0) + 1); }
  return [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c).find((c) => sat(c) > 0.4 && lum(c) > 0.12 && lum(c) < 0.9) ?? null;
}

/** Replaces the reference's main (most used saturated) colour with the client's across the styles and pages. */
export function recolorSite(files: DraftFile[], hex: string): { files: DraftFile[]; notes: string[] } {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { files, notes: [] };
  const accent = mainAccent(files);
  if (!accent || accent === hex.toLowerCase()) return { files, notes: [] };
  const short = accent[1] === accent[2] && accent[3] === accent[4] && accent[5] === accent[6] ? `#${accent[1]}${accent[3]}${accent[5]}` : null;
  const rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16)); const nr = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const reHex = new RegExp(`${accent}\\b${short ? `|${short}(?![0-9a-fA-F])` : ""}`, "gi"); const reRgb = new RegExp(`rgba?\\(\\s*${rgb[0]}\\s*,\\s*${rgb[1]}\\s*,\\s*${rgb[2]}\\s*(,|\\))`, "gi");
  let n = 0;
  const out = files.map((f) => {
    if (f.b64 || !/\.(css|html?)$/i.test(f.path)) return f;
    const c = f.content.replace(reHex, () => { n++; return hex; }).replace(reRgb, (m, t: string) => { n++; return m.startsWith("rgba") ? `rgba(${nr.join(",")}${t}` : `rgb(${nr.join(",")}${t}`; });
    return c === f.content ? f : { ...f, content: c };
  });
  return { files: out, notes: [`Your brand colour replaces the reference's main colour (${accent}) in ${n} place(s). Shades made from it (hover colours) may need a look.`] };
}

/** Links in the pages that lead to a page this copy does not have go to the home page instead of to an error. Returns how many were changed. */
export function relinkDead(files: DraftFile[]): { files: DraftFile[]; changed: number } {
  const have = new Set(files.map((f) => f.path)); const home = homePath(files); let changed = 0;
  const out = files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const html = f.content.replace(/(<a\b[^>]*?\shref\s*=\s*)(["'])([^"']*)\2/gi, (m, pre: string, q: string, v: string) => {
      const t = resolveLink(f.path, v, have); if (!t || have.has(t)) return m;
      if (!(/\.html?$/i.test(t) || !/\.[a-z0-9]{2,5}$/i.test(t.split("/").pop()!))) return m;
      changed++; return `${pre}${q}${relHref(f.path, home)}${q}`;
    });
    return html === f.content ? f : { ...f, content: html };
  });
  return { files: out, changed };
}

/** A strip of three or more big figures (members, events, years of ministry) is the reference's own claim, not the client's. Unless the client's brief gives that number, the
    whole strip is removed. A figure counts as "given" when the same digits appear in the brief. */
export function removeInventedStats(files: DraftFile[], brief: Brief, existing = ""): { files: DraftFile[]; removed: number } {
  const given = `${brief.about} ${brief.services ?? ""} ${brief.notes ?? ""} ${brief.different ?? ""} ${brief.address ?? ""} ${existing}`;
  const NUM = /^\s*[\d][\d,.]*\s?[+%kKmM]?\s*$/; let removed = 0;
  const out = files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const doc = parseDocument(f.content, { withStartIndices: true, withEndIndices: true }); const kill: { start: number; end: number }[] = [];
    const txt = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && !/^(script|style|svg)$/.test(n.name) ? n.children.map(txt).join(" ") : "");
    const numeric = (el: Element): string | null => { let hit: string | null = null; const walk = (n: AnyNode) => { if (hit) return; if (n.type === "text") { const t = (n as unknown as { data: string }).data; if (NUM.test(t)) hit = t.trim(); return; } if (isEl(n) && !/^(script|style|svg)$/.test(n.name)) n.children.forEach(walk); }; walk(el); return hit; };
    const visit = (n: AnyNode) => {
      if (!isEl(n)) return;
      const kids = n.children.filter(isEl);
      if (kids.length >= 3 && kids.length <= 8) {
        const figs = kids.map(numeric); const withNum = figs.filter(Boolean) as string[];
        if (withNum.length >= 3 && withNum.length >= kids.length - 1 && flat(txt(n)).length < 500 && !withNum.some((v) => given.includes(v.replace(/[^\d]/g, "")) && v.replace(/[^\d]/g, "").length >= 2)) { const p = pos(n); if (p.startIndex != null && p.endIndex != null) { kill.push({ start: p.startIndex, end: p.endIndex + 1 }); return; } }
      }
      n.children.forEach(visit);
    };
    doc.children.forEach(visit);
    if (!kill.length) return f; removed += kill.length; return { ...f, content: cut(f.content, kill) };
  });
  return { files: out, removed };
}

const MOTION_CSS = `/* scroll reveals added by the CMS: content stays visible without JavaScript and under reduced motion */
.mo-js .mo-hide{opacity:0;transform:translate3d(0,22px,0);transition:opacity .8s cubic-bezier(.23,1,.32,1),transform .8s cubic-bezier(.23,1,.32,1);transition-delay:calc(var(--mo-i,0)*80ms)}
.mo-js .mo-hide.mo-left{transform:translate3d(-26px,0,0)}.mo-js .mo-hide.mo-right{transform:translate3d(26px,0,0)}.mo-js .mo-hide.mo-scale{transform:scale(.96)}
.mo-js .mo-hide.mo-in{opacity:1;transform:none}
.mo-header-solid{box-shadow:0 2px 18px rgba(0,0,0,.12)!important}
@media (prefers-reduced-motion:reduce){.mo-js .mo-hide{opacity:1;transform:none;transition:opacity .15s}}
`;
const MOTION_JS = `(function(){
var d=document.documentElement;if(!("IntersectionObserver" in window)||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var kinds=["","mo-left","mo-right","mo-scale"],k=0,vh=innerHeight||800;
function mark(el,i){if(el.classList.contains("mo-hide"))return;var r=el.getBoundingClientRect();if(r.top<vh*0.9&&r.bottom>0)return;el.classList.add("mo-hide");var kind=kinds[k++%kinds.length];if(kind)el.classList.add(kind);el.style.setProperty("--mo-i",Math.min(i,6))}
var secs=[].slice.call(document.querySelectorAll("main > *, section, article")).filter(function(e){return !e.closest("header,nav,footer")});
secs.forEach(function(s){mark(s,0);var kids=[].slice.call(s.children).filter(function(c){return c.offsetHeight>40});if(kids.length>=3&&kids.length<=12)kids.forEach(function(c,i){mark(c,i)})});
d.classList.add("mo-js");
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("mo-in");io.unobserve(e.target)}})},{threshold:0.12,rootMargin:"0px 0px -6% 0px"});
[].slice.call(document.querySelectorAll(".mo-hide")).forEach(function(e){io.observe(e)});
var hd=document.querySelector("header");if(hd){var on=function(){hd.classList.toggle("mo-header-solid",scrollY>24)};addEventListener("scroll",on,{passive:true});on()}
})();
`;

/** A copied site that does not move gets the CMS's motion basics: sections and the items inside them reveal as they scroll in (varied, staggered, visible without JavaScript and
    under reduced motion) and the header gets a shadow once the page scrolls. A site that already animates (keyframes, scroll libraries, reveals) is left exactly as it is. */
export function addMotion(files: DraftFile[]): { files: DraftFile[]; added: boolean } {
  const text = files.filter((f) => !f.b64 && /\.(css|js|html?)$/i.test(f.path)).map((f) => f.content).join("\n");
  const alive = /IntersectionObserver|ScrollTrigger|gsap|AOS\.init|data-aos|wow\.min|lottie|Webflow\.require|data-w-id|framer-motion/i.test(text) || (text.match(/@keyframes/g) ?? []).length >= 4;
  if (alive) return { files, added: false };
  const cssPath = files.some((f) => f.path === "css/motion.css") ? "css/motion-site.css" : "css/motion.css"; const jsPath = files.some((f) => f.path === "js/motion.js") ? "js/motion-site.js" : "js/motion.js";
  const out = files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const up = f.path.includes("/") ? "../".repeat(f.path.split("/").length - 1) : "";
    let html = f.content;
    if (!html.includes(cssPath)) html = html.replace(/<\/head>/i, `  <link rel="stylesheet" href="${up}${cssPath}">\n</head>`);
    if (!html.includes(jsPath)) html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `<script src="${up}${jsPath}"></script>\n</body>`) : html;
    return html === f.content ? f : { ...f, content: html };
  });
  return { files: [...out, { path: cssPath, content: MOTION_CSS }, { path: jsPath, content: MOTION_JS }], added: true };
}
