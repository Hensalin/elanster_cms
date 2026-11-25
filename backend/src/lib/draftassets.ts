import { z } from "zod";
import type { DraftFile } from "@/db/schema";

/* Click-to-edit for pictures and vectors in an unpublished draft (no AI involved).
   - replaceImage: a new picture takes the place of an old one everywhere it is used: <img src/srcset>, CSS url(),
     inline styles and image paths written in JavaScript (sliders, galleries). Each reference is matched by the file it
     resolves to from its own file's folder, so "images/a.jpg" in index.html and "../images/a.jpg" in css/style.css are
     the same picture.
   - replaceSvg: one inline <svg> on a page (counted top-level, in source order: the same count DraftPreview uses to tag
     them) is swapped for new SVG code, after a safety check. */

const IMG_EXT = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
const TEXT = /\.(html?|css|js|json|svg|webmanifest|txt)$/i;
const MIME_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };

export const uploadSchema = z.object({
  name: z.string().max(80).default("image"),
  type: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]),
  b64: z.string().min(8).max(3_400_000).regex(/^[A-Za-z0-9+/=]+$/),
});

const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");
const resolve = (base: string, rel: string) => {
  const out: string[] = [];
  for (const s of (base + rel.split(/[?#]/)[0]).split("/")) { if (s === "." || s === "") continue; if (s === "..") out.pop(); else out.push(s); }
  return out.join("/");
};
const relFrom = (fromDir: string, target: string) => {
  const a = fromDir.split("/").filter(Boolean), b = target.split("/");
  let i = 0; while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return "../".repeat(a.length - i) + b.slice(i).join("/");
};
const isExternal = (u: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u);

/** Rejects SVG that could run code or load outside content. Returns cleaned SVG or an error. */
export function cleanSvg(svg: string): { ok: true; svg: string } | { ok: false; error: string } {
  const s = svg.replace(/^﻿/, "").replace(/<\?xml[\s\S]*?\?>/gi, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!/^<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s)) return { ok: false, error: "That is not SVG code (it must start with <svg and end with </svg>)." };
  if (s.length > 250_000) return { ok: false, error: "That SVG is too large (max 250 KB)." };
  if (/<(script|foreignObject|iframe|embed|object|use[^>]+href\s*=\s*["']?(?:https?:|\/\/))/i.test(s) || /\son[a-z]+\s*=/i.test(s) || /(javascript|vbscript):/i.test(s) || /<!ENTITY/i.test(s) || /href\s*=\s*["']?(https?:|\/\/|data:text)/i.test(s))
    return { ok: false, error: "That SVG contains scripts or outside links, which are not allowed." };
  return { ok: true, svg: s };
}

/** Every image reference in a text file: [start, end, resolved target]. External addresses resolve to themselves. */
function imageRefs(f: DraftFile) {
  const out: { start: number; end: number; raw: string; target: string; base: string }[] = [];
  const re = /(["'(\s=,`])([^"'`()\s<>,]+?\.(?:png|jpe?g|webp|gif|svg|avif))(?=[?#"'`)\s>,])/gi;
  // Paths in JavaScript are used by the page at run time, so they resolve from the site root (where pages live), not from js/.
  const base = /\.js$/i.test(f.path) ? "" : dirOf(f.path);
  for (let m; (m = re.exec(f.content)); ) {
    const raw = m[2]; if (raw.startsWith("data:")) continue;
    const start = m.index + m[1].length;
    out.push({ start, end: start + raw.length, raw, base, target: isExternal(raw) ? raw : resolve(raw.startsWith("/") ? "" : base, raw.replace(/^\//, "")) });
  }
  return out;
}

/** Replaces one picture with an uploaded one across every text file of the draft. `from` is a file path in the draft
    (as resolved from the site root) or an outside address used by the site. */
export function replaceImage(files: DraftFile[], from: string, up: z.infer<typeof uploadSchema>): { ok: true; files: DraftFile[]; changed: number; path: string } | { ok: false; error: string } {
  const ext = MIME_EXT[up.type];
  let newFile: DraftFile;
  if (ext === "svg") {
    const c = cleanSvg(Buffer.from(up.b64, "base64").toString("utf8")); if (!c.ok) return c;
    newFile = { path: "", content: c.svg };
  } else newFile = { path: "", content: up.b64, b64: true };
  const taken = new Set(files.map((f) => f.path));
  const safe = up.name.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "image";
  let n = 1, path = `images/${safe}.${ext}`; while (taken.has(path)) path = `images/${safe}-${++n}.${ext}`;
  newFile.path = path;

  const target = isExternal(from) ? from : resolve("", from.replace(/^\//, ""));
  let changed = 0;
  const out = files.map((f) => {
    if (f.b64 || !TEXT.test(f.path) || f.path === target) return f;
    const refs = imageRefs(f).filter((r) => r.target === target); if (!refs.length) return f;
    let c = f.content;
    for (const r of refs.reverse()) c = c.slice(0, r.start) + (r.raw.startsWith("/") ? "/" + path : relFrom(r.base, path)) + c.slice(r.end);
    changed += refs.length; return { ...f, content: c };
  });
  if (!changed) return { ok: false, error: "That picture was not found in the website's files." };
  out.push(newFile);
  // Drop the old file when nothing uses it any more (keeps the draft small).
  const stillUsed = out.some((f) => !f.b64 && TEXT.test(f.path) && imageRefs(f).some((r) => r.target === target));
  return { ok: true, files: stillUsed ? out : out.filter((f) => f.path !== target), changed, path };
}

/** [start, end] of each top-level <svg>…</svg> in an HTML file, in source order (nested <svg> stay inside their parent). */
export function svgRanges(html: string): [number, number][] {
  const out: [number, number][] = []; const re = /<svg\b|<\/svg\s*>/gi; let depth = 0, start = -1;
  for (let m; (m = re.exec(html)); ) {
    if (m[0][1] !== "/") { if (depth++ === 0) start = m.index; }
    else if (depth > 0 && --depth === 0) out.push([start, m.index + m[0].length]);
  }
  return out;
}

/** Uses a picture that is already in the draft in place of another one, everywhere the other one is used (the picture library in the editor). */
export function repointImage(files: DraftFile[], from: string, to: string): { ok: true; files: DraftFile[]; changed: number } | { ok: false; error: string } {
  const target = isExternal(from) ? from : resolve("", from.replace(/^\//, ""));
  const dest = files.find((f) => f.path === to); if (!dest || !IMG_EXT.test(to)) return { ok: false, error: "That picture is not in this website." };
  if (target === to) return { ok: false, error: "That picture is already in use there." };
  let changed = 0;
  const out = files.map((f) => {
    if (f.b64 || !TEXT.test(f.path) || f.path === target) return f;
    const refs = imageRefs(f).filter((r) => r.target === target); if (!refs.length) return f;
    let c = f.content;
    for (const r of refs.reverse()) c = c.slice(0, r.start) + (r.raw.startsWith("/") ? "/" + to : relFrom(r.base, to)) + c.slice(r.end);
    changed += refs.length; return { ...f, content: c };
  });
  if (!changed) return { ok: false, error: "That picture was not found in the website's files." };
  const stillUsed = out.some((f) => !f.b64 && TEXT.test(f.path) && imageRefs(f).some((r) => r.target === target));
  return { ok: true, files: stillUsed ? out : out.filter((f) => f.path !== target), changed };
}

export function replaceSvg(files: DraftFile[], page: string, index: number, svg: string): { ok: true; files: DraftFile[] } | { ok: false; error: string } {
  const c = cleanSvg(svg); if (!c.ok) return c;
  const f = files.find((x) => x.path === page && !x.b64); if (!f) return { ok: false, error: "That page was not found." };
  const r = svgRanges(f.content)[index]; if (!r) return { ok: false, error: "That vector was not found on the page." };
  // Keep the old element's class/id/aria so the site's CSS still sizes and styles the new one.
  const oldOpen = f.content.slice(r[0], f.content.indexOf(">", r[0]) + 1);
  const keep = ["class", "id", "aria-hidden", "aria-label", "role", "width", "height", "style"].map((a) => oldOpen.match(new RegExp(`\\s${a}\\s*=\\s*("[^"]*"|'[^']*')`, "i"))?.[0] ?? "").join("");
  const next = c.svg.replace(/^<svg\b([^>]*)>/i, (_m, attrs: string) => {
    const stripped = attrs.replace(/\s(class|id|aria-hidden|aria-label|role|width|height|style)\s*=\s*("[^"]*"|'[^']*')/gi, "");
    return `<svg${stripped}${keep}>`;
  });
  return { ok: true, files: files.map((x) => (x === f ? { ...x, content: f.content.slice(0, r[0]) + next + f.content.slice(r[1]) } : x)) };
}

export const isImagePath = (p: string) => IMG_EXT.test(p);

export type ImageSlot = { path: string; alt: string; width?: number; height?: number; page: string };
const attr = (tag: string, a: string) => tag.match(new RegExp(`\\s${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((x) => x !== undefined);
/** The pictures of a draft that exist as files in it, with the alt text and size the page gives each (first use wins).
    Raster pictures only by default: vectors are replaced with replaceSvg or the SVG upload, not generated. */
export function imageSlots(files: DraftFile[], opts: { raster?: boolean } = {}): ImageSlot[] {
  const have = new Set(files.map((f) => f.path)); const out = new Map<string, ImageSlot>();
  for (const f of files) {
    if (f.b64 || !/\.html?$/i.test(f.path)) continue;
    for (const m of f.content.matchAll(/<img\b[^>]*>/gi)) {
      const src = attr(m[0], "src"); if (!src || isExternal(src) || src.startsWith("data:")) continue;
      const path = resolve(src.startsWith("/") ? "" : dirOf(f.path), src.replace(/^\//, ""));
      if (!have.has(path) || out.has(path) || (opts.raster && !/\.(png|jpe?g|webp|gif|avif)$/i.test(path))) continue;
      const w = Number(attr(m[0], "width")), h = Number(attr(m[0], "height"));
      out.set(path, { path, alt: (attr(m[0], "alt") ?? "").trim(), width: w > 0 ? w : undefined, height: h > 0 ? h : undefined, page: f.path });
    }
  }
  return [...out.values()];
}
