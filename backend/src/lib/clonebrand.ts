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
export function brandSwap(files: DraftFile[], brief: Brief, o: { refName?: string; logo?: { name: string; type: "image/png" | "image/jpeg" | "image/webp"; b64: string } }): { files: DraftFile[]; notes: string[] } {
  const notes: string[] = []; let cur = files; const name = flat(brief.name);
  const core = o.refName ? coreName(o.refName) : ""; const re = core.length >= 4 ? new RegExp(`\\b${core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi") : null;
  // 1) logos
  const logoPaths: string[] = [];
  cur = cur.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const doc = parseDocument(f.content, { withStartIndices: true, withEndIndices: true }); const swaps: { start: number; end: number; text: string }[] = [];
    const walk = (n: AnyNode, inHeader: boolean, first: { v: boolean }) => {
      if (!isEl(n)) return;
      const cls = `${n.attribs.class ?? ""} ${n.attribs.id ?? ""}`;
      const here = inHeader || n.name === "header" || n.name === "footer" || LOGO_HINT.test(cls);
      if (n.name === "img") {
        const src = n.attribs.src ?? ""; const hint = LOGO_HINT.test(`${src} ${n.attribs.alt ?? ""} ${cls}`) || (n.parent && isEl(n.parent as AnyNode) && LOGO_HINT.test(`${(n.parent as Element).attribs.class ?? ""}`));
        if (hint || (here && first.v && n.name === "img" && (n.parent as Element | null)?.name === "a")) {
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

  // 2) names, titles, descriptions, icon and share picture on every page
  const first = (s: string) => flat(s).split(/(?<=[.!?])\s/)[0]?.slice(0, 155) ?? "";
  cur = cur.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    let html = f.content;
    if (re) html = html.replace(/(>)([^<]+)(<)/g, (_m, a: string, t: string, b: string) => a + t.replace(re, name) + b).replace(/(\s(?:alt|title|aria-label|content)\s*=\s*)(["'])([^"']*)\2/gi, (_m, p: string, q: string, v: string) => p + q + v.replace(re, name) + q);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]; const heading = flat((h1 ?? "").replace(/<[^>]+>/g, "")).slice(0, 60);
    const isHome = f.path === "index.html"; const label = isHome ? "" : heading;
    html = writeMeta(html, { title: isHome ? `${name}${brief.address ? ` | ${brief.address.split(",").slice(-2).join(",").trim()}` : ""}`.slice(0, 70) : `${label || f.path.replace(/\.html?$/, "")} | ${name}`.slice(0, 70), description: isHome ? first(brief.about) : `${label || name}${label ? ` at ${name}` : ""}${brief.address ? `, ${brief.address}` : ""}.`.slice(0, 155), ogImage: "" });
    html = html.replace(/<meta\b[^>]*name=["'](?:author|generator)["'][^>]*>\s*/gi, "").replace(/<meta\b[^>]*property=["']og:(?:url|site_name)["'][^>]*>\s*/gi, "").replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, "");
    if (!o.logo) html = html.replace(/<link\b(?=[^>]*rel=["'](?:shortcut )?icon["'])[^>]*>\s*/gi, "");
    return html === f.content ? f : { ...f, content: html };
  });
  return { files: cur, notes };
}

/** Replaces the reference's main (most used saturated) colour with the client's across the styles and pages. */
export function recolorSite(files: DraftFile[], hex: string): { files: DraftFile[]; notes: string[] } {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { files, notes: [] };
  const norm = (c: string) => { const m = c.toLowerCase().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/); if (!m) return null; const h = m[1]; return "#" + (h.length === 3 ? h.split("").map((x) => x + x).join("") : h); };
  const sat = (h: string) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
  const lum = (h: string) => (parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11) / 255;
  const text = files.filter((f) => !f.b64 && /\.(css|html?)$/i.test(f.path));
  const count = new Map<string, number>();
  for (const f of text) for (const m of f.content.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)) { const c = norm(m[0]); if (c) count.set(c, (count.get(c) ?? 0) + 1); }
  const accent = [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c).find((c) => sat(c) > 0.4 && lum(c) > 0.12 && lum(c) < 0.9);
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
