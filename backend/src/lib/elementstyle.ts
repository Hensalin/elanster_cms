import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { DraftFile } from "@/db/schema";
import { svgRanges } from "./draftassets";

/* Changing one element of a draft page from the editor's right-hand panel (colour, size, weight, alignment, background, corners) and
   related single-element changes (a video's address, an icon's colours). The browser says which element by its place in the page:
   the index of each ancestor among its element siblings, from <body> down, plus the tag names along the way. The server walks the
   same path in its own copy of the HTML and refuses if any tag name differs, so it can never change a different element.
   Only a short list of CSS properties with strictly checked values can be written, as an inline style on that element. */

const isEl = (n: AnyNode): n is Element => n.type === "tag" || n.type === "script" || n.type === "style";
const idx = (n: AnyNode) => n as unknown as { startIndex: number | null };

export type Loc = { start: number; openEnd: number };

/** Where an element's opening tag is in the HTML, from its path, or null when the path does not match this page. */
export function locate(html: string, path: number[], tags: string[]): Loc | null {
  if (!path.length || path.length !== tags.length || path.length > 40 || path.some((n) => !Number.isInteger(n) || n < 0)) return null;
  const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
  const body = (function find(ns: AnyNode[]): Element | null { for (const n of ns) { if (!isEl(n)) continue; if (n.name === "body") return n; const f = find(n.children); if (f) return f; } return null; })(doc.children);
  let cur = body; if (!cur) return null;
  for (let d = 0; d < path.length; d++) {
    const next: Element | undefined = cur.children.filter(isEl)[path[d]];
    if (!next || next.name !== tags[d]) return null;
    cur = next;
  }
  const a = idx(cur).startIndex; if (a == null) return null;
  let q = "", i = a;
  for (; i < html.length; i++) { const ch = html[i]; if (q) { if (ch === q) q = ""; } else if (ch === '"' || ch === "'") q = ch; else if (ch === ">") break; }
  return i < html.length ? { start: a, openEnd: i } : null;
}

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|transparent)$/i;
const SIZE = (max: number) => (v: string) => /^\d{1,3}(\.\d{1,2})?(px|rem|em|%)$/.test(v) && parseFloat(v) <= max;
export const STYLE_PROPS: Record<string, { css: string; ok: (v: string) => boolean }> = {
  color: { css: "color", ok: (v) => COLOR.test(v) },
  background: { css: "background-color", ok: (v) => COLOR.test(v) },
  fontSize: { css: "font-size", ok: SIZE(300) },
  fontWeight: { css: "font-weight", ok: (v) => /^[1-9]00$/.test(v) },
  textAlign: { css: "text-align", ok: (v) => ["left", "center", "right", "justify"].includes(v) },
  borderRadius: { css: "border-radius", ok: SIZE(999) },
};

const STYLE_ATTR = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
/** Merges declarations into an opening tag's style attribute. A value of null removes that property. Values must already be checked. */
export function mergeStyleAttr(tag: string, decls: Record<string, string | null>): string {
  const m = tag.match(STYLE_ATTR); const map = new Map<string, string>();
  for (const part of (m?.[1] ?? m?.[2] ?? "").split(";")) { const c = part.indexOf(":"); if (c > 0) map.set(part.slice(0, c).trim().toLowerCase(), part.slice(c + 1).trim()); }
  for (const [k, v] of Object.entries(decls)) { if (v === null) map.delete(k); else map.set(k, v); }
  const css = [...map].map(([k, v]) => `${k}:${v}`).join(";");
  const attr = css ? ` style="${css}"` : "";
  if (m) return tag.replace(STYLE_ATTR, attr);
  return attr ? tag.replace(/\s*(\/?)>$/, `${attr}$1>`) : tag;
}

export type Result = { ok: true; files: DraftFile[] } | { ok: false; error: string };
const withPage = (files: DraftFile[], page: string, fn: (html: string) => string | null): Result => {
  const f = files.find((x) => x.path === page && !x.b64); if (!f) return { ok: false, error: "That page was not found." };
  const next = fn(f.content); if (next === null) return { ok: false, error: "That part of the page could not be found any more. Click it again." };
  return { ok: true, files: files.map((x) => (x === f ? { ...x, content: next } : x)) };
};

/** Sets or clears style properties on one element. `props`: { color: "#e86a2a", fontSize: "32px", fontWeight: "" } (empty = remove). */
export function setElementStyle(files: DraftFile[], page: string, path: number[], tags: string[], props: Record<string, string>): Result {
  const decls: Record<string, string | null> = {};
  for (const [k, raw] of Object.entries(props)) {
    const p = STYLE_PROPS[k]; if (!p) return { ok: false, error: `Cannot change “${k}”.` };
    const v = String(raw).trim(); if (!v) { decls[p.css] = null; continue; }
    if (!p.ok(v)) return { ok: false, error: `“${v}” is not a valid ${k.replace(/([A-Z])/g, " $1").toLowerCase()}.` };
    decls[p.css] = v;
  }
  if (!Object.keys(decls).length) return { ok: false, error: "Nothing to change." };
  return withPage(files, page, (html) => { const l = locate(html, path, tags); if (!l) return null; return html.slice(0, l.start) + mergeStyleAttr(html.slice(l.start, l.openEnd + 1), decls) + html.slice(l.openEnd + 1); });
}

/** Changes one attribute (a video's src, a link's href) on one element. The caller has already checked the value. */
export function setElementAttr(files: DraftFile[], page: string, path: number[], tags: string[], name: "src" | "href", value: string): Result {
  return withPage(files, page, (html) => {
    const l = locate(html, path, tags); if (!l) return null;
    const tag = html.slice(l.start, l.openEnd + 1); const re = new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*')`, "i");
    const safe = value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const next = re.test(tag) ? tag.replace(re, `$1"${safe}"`) : tag.replace(/\s*(\/?)>$/, ` ${name}="${safe}"$1>`);
    return html.slice(0, l.start) + next + html.slice(l.openEnd + 1);
  });
}

/** Recolours an inline icon: every explicit fill/stroke colour inside it becomes `color`; an icon that uses currentColor gets `color` on itself. */
export function recolorSvg(files: DraftFile[], page: string, index: number, color: string): Result {
  if (!COLOR.test(color)) return { ok: false, error: "That is not a valid colour." };
  return withPage(files, page, (html) => {
    const r = svgRanges(html)[index]; if (!r) return null;
    let svg = html.slice(r[0], r[1]); let n = 0;
    svg = svg.replace(/(\s(?:fill|stroke)\s*=\s*)(["'])(?!none|currentColor|url\()([^"']*)\2/gi, (_m, p: string, q: string) => { n++; return `${p}${q}${color}${q}`; });
    svg = svg.replace(/((?:fill|stroke)\s*:\s*)(?!none|currentColor|url\()([^;"']+)/gi, (_m, p: string) => { n++; return `${p}${color}`; });
    const open = svg.match(/^<svg\b(?:"[^"]*"|'[^']*'|[^'">])*>/)?.[0] ?? "";
    if (open) svg = mergeStyleAttr(open, { color }) + svg.slice(open.length);
    return html.slice(0, r[0]) + svg + html.slice(r[1]) + (n ? "" : "");
  });
}
