import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { DraftFile } from "@/db/schema";

/* Removing or copying ONE element of a draft page: a button, a picture, a card, an FAQ entry, a menu item, a social link, a line of text.
   The element is found the same way as everywhere else in the editor (the index of each ancestor among its element siblings from <body>
   down, plus the tag names, all checked), so a stale click can never remove a different element. Pictures and other files are never
   deleted here: only the markup goes, so a picture used on another page stays where it is. */

type Pos = { startIndex: number | null; endIndex: number | null };
const isEl = (n: AnyNode): n is Element => n.type === "tag" || n.type === "script" || n.type === "style";
const pos = (n: AnyNode) => n as unknown as Pos;
type Res = { ok: true; files: DraftFile[] } | { ok: false; error: string };
const KEEP = new Set(["body", "html", "head"]);

/** The element at a path with its exact range in the HTML, or null when the path no longer matches this page. */
export function elementRange(html: string, path: number[], tags: string[]): { start: number; end: number; el: Element; parent: Element | null } | null {
  if (!path.length || path.length !== tags.length || path.length > 40 || path.some((n) => !Number.isInteger(n) || n < 0)) return null;
  const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
  const body = (function find(ns: AnyNode[]): Element | null { for (const n of ns) { if (!isEl(n)) continue; if (n.name === "body") return n; const f = find(n.children); if (f) return f; } return null; })(doc.children);
  if (!body) return null;
  let cur: Element = body, parent: Element | null = null;
  for (let d = 0; d < path.length; d++) {
    const next: Element | undefined = cur.children.filter(isEl)[path[d]];
    if (!next || next.name !== tags[d]) return null;
    parent = cur; cur = next;
  }
  const { startIndex: a, endIndex: b } = pos(cur); if (a == null) return null;
  // Void elements (img, br, input) have no end index of their own: the range ends at the closing ">" of the opening tag.
  let end = b != null ? b + 1 : -1;
  if (end < 0) { let q = "", i = a; for (; i < html.length; i++) { const ch = html[i]; if (q) { if (ch === q) q = ""; } else if (ch === '"' || ch === "'") q = ch; else if (ch === ">") break; } end = i + 1; }
  return { start: a, end, el: cur, parent };
}

const onlyChild = (parent: Element, el: Element) => parent.children.every((c) => c === el || (c.type === "text" && !(c as unknown as { data: string }).data.trim()) || c.type === "comment");

/** Removes an element. A list item or link that would be left empty inside its own wrapper (the <li> around a menu link) goes with it. */
export function removeElement(files: DraftFile[], page: string, path: number[], tags: string[]): Res {
  const f = files.find((x) => x.path === page && !x.b64); if (!f) return { ok: false, error: "That page was not found." };
  const r = elementRange(f.content, path, tags); if (!r) return { ok: false, error: "That part of the page could not be found any more. Click it again." };
  if (KEEP.has(r.el.name)) return { ok: false, error: "That part cannot be removed." };
  let { start, end } = r;
  // Climb out of wrappers that only exist for this element: <li><a>…</a></li>.
  let el = r.el, parent = r.parent;
  while (parent && parent.name === "li" && onlyChild(parent, el)) {
    const p = pos(parent); if (p.startIndex == null || p.endIndex == null) break;
    start = p.startIndex; end = p.endIndex + 1; el = parent; parent = parent.parent as Element | null;
  }
  const html = f.content;
  const before = html.slice(0, start).replace(/[ \t]*$/, ""), after = html.slice(end).replace(/^[ \t]*\r?\n/, "");
  return { ok: true, files: files.map((x) => (x === f ? { ...x, content: before + after } : x)) };
}

/** Puts a copy of an element right after itself (a button next to a button, another card, another FAQ entry). Ids in the copy get a suffix. */
export function duplicateElement(files: DraftFile[], page: string, path: number[], tags: string[]): Res {
  const f = files.find((x) => x.path === page && !x.b64); if (!f) return { ok: false, error: "That page was not found." };
  const r = elementRange(f.content, path, tags); if (!r) return { ok: false, error: "That part of the page could not be found any more. Click it again." };
  if (KEEP.has(r.el.name)) return { ok: false, error: "That part cannot be copied." };
  const used = new Set([...f.content.matchAll(/\sid\s*=\s*(["'])([^"']+)\1/gi)].map((m) => m[2]));
  let raw = f.content.slice(r.start, r.end); let n = 0;
  for (const m of [...raw.matchAll(/\sid\s*=\s*(["'])([^"']+)\1/gi)]) {
    const id = m[2]; let next = `${id}-copy${++n}`; while (used.has(next)) next = `${id}-copy${++n}`; used.add(next);
    raw = raw.replace(new RegExp(`(\\sid\\s*=\\s*)(["'])${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\2`, "g"), (_x, p: string, q: string) => `${p}${q}${next}${q}`);
  }
  const inline = /^[ \t]*$/.test(f.content.slice(f.content.lastIndexOf("\n", r.start - 1) + 1, r.start));   // sits alone on its line → copy goes on a new line
  const indent = inline ? f.content.slice(f.content.lastIndexOf("\n", r.start - 1) + 1, r.start) : "";
  const html = f.content.slice(0, r.end) + (inline ? `\n${indent}${raw}` : ` ${raw}`) + f.content.slice(r.end);
  return { ok: true, files: files.map((x) => (x === f ? { ...x, content: html } : x)) };
}
