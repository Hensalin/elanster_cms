import type { DraftFile } from "@/db/schema";
import { imageSlots, replaceImage } from "./draftassets";
import { findStockPhotos } from "./stockphotos";

/* No blank picture places. Wherever a draft has a plain placeholder frame (a flat grey rectangle where a photograph belongs), this fills it with a sample picture:
   a free online photo (CC0) that fits what the site is about, chosen from the picture's own description where it has one. Only when no photo can be found at all
   (the photo search is offline) a drawn sample scene is used, so a place is never left empty. The client replaces them with their own photos later; nothing is claimed to be their church. */

const isFrameSvg = (f: DraftFile) => !f.b64 && /\.svg$/i.test(f.path) && (/(^|\/)sample-scene/i.test(f.path) || (f.content.length < 700 && /<rect\b/i.test(f.content) && !/<(path|circle|text|image|g|polygon|ellipse)\b/i.test(f.content)));   // a drawn sample scene counts as blank too, so a later run swaps it for an online photo
/** The plain frames of a draft: the pictures the pages show that are nothing but a flat rectangle. */
export const SAFE_MARK = "Chosen with the church-safe photo filter (v2).";
/** Online photos placed before the safety filter existed (no mark in the credits file) are chosen again, because their subjects were never checked. */
const unreviewed = (files: DraftFile[]) => { const c = files.find((f) => f.path === "images/CREDITS.txt"); const marked = !!c && Buffer.from(c.content, "base64").toString("utf8").includes(SAFE_MARK); return marked ? [] : files.filter((f) => f.b64 && /^images\/(sample|stock)-\d+\.(jpe?g|png|webp)$/i.test(f.path)).map((f) => f.path); };
export function frameSlots(files: DraftFile[]) {
  const frames = new Set([...files.filter(isFrameSvg).map((f) => f.path), ...unreviewed(files)]);
  return imageSlots(files).filter((s) => frames.has(s.path));
}

const SCENES: [string, string, string, string][] = [["#dde8f2", "#f3dba0", "#9db8a2", "#7fa08a"], ["#f1e3d3", "#f0b98d", "#b7a58f", "#8f7f6d"], ["#dfe9e6", "#f6e6a8", "#a9c0ae", "#86a794"], ["#e8e1f0", "#f3cfa4", "#b3a9c4", "#8f86a5"]];
/** A drawn sample scene of the given size: sky, a low sun, two hills. */
export function sampleScene(i: number, w: number, h: number): string {
  const [sky, sun, h1, h2] = SCENES[i % SCENES.length]; const r = Math.round(Math.min(w, h) * 0.11);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${sky}"/><circle cx="${Math.round(w * 0.72)}" cy="${Math.round(h * 0.32)}" r="${r}" fill="${sun}"/><path d="M0 ${Math.round(h * 0.72)} Q${Math.round(w * 0.3)} ${Math.round(h * 0.5)} ${Math.round(w * 0.6)} ${Math.round(h * 0.7)} T${w} ${Math.round(h * 0.62)} V${h} H0 Z" fill="${h1}"/><path d="M0 ${Math.round(h * 0.86)} Q${Math.round(w * 0.35)} ${Math.round(h * 0.7)} ${Math.round(w * 0.7)} ${Math.round(h * 0.86)} T${w} ${Math.round(h * 0.8)} V${h} H0 Z" fill="${h2}"/></svg>`;
}

const GENERIC = ["interior", "congregation", "community gathering", "children", "prayer", "volunteers", "worship", "family", "building exterior", "choir", "bible", "stained glass", "garden", "hands", "candles", "altar", "street", "people"];
export async function fillFrames(files: DraftFile[], kind: string): Promise<{ files: DraftFile[]; online: number; drawn: number; credits: string[] }> {
  let cur = files; let online = 0, drawn = 0; const credits: string[] = [];
  const slots = frameSlots(cur).sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));
  if (!slots.length) return { files, online, drawn, credits };
  const base = kind.replace(/\b(website|site|company|business)\b/gi, "").trim().slice(0, 40) || "community";
  // photos for the places, in this order: what the picture's own description says, then general scenes for this kind of site
  const pool: { content: string; type: "image/png" | "image/jpeg" | "image/webp"; credit: string; used: boolean }[] = [];
  const queries = [...new Set([...slots.map((s) => s.alt.replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim()).filter((a) => a.length > 6).slice(0, 4).map((a) => `${base} ${a}`.slice(0, 80)), ...GENERIC.map((g) => `${base} ${g}`)])];
  for (const q of queries) {
    if (pool.length >= slots.length) break;
    try { for (const p of await findStockPhotos(q, 4)) if (!pool.some((x) => x.content === p.content)) pool.push({ content: p.content, type: /\.png$/i.test(p.path) ? "image/png" : /\.webp$/i.test(p.path) ? "image/webp" : "image/jpeg", credit: p.credit, used: false }); } catch { /* try the next search */ }
  }
  let scene = 0;
  for (const s of slots) {
    if (!cur.some((f) => f.path === s.path)) continue;   // already replaced together with another place that used the same file
    // every place gets an online photo; when the search found fewer photos than places, the photos are used again rather than leaving a place plain
    const photo = pool.find((p) => !p.used) ?? (pool.length ? pool[(online + drawn) % pool.length] : undefined);
    if (photo) { photo.used = true; const r = replaceImage(cur, s.path, { name: `sample-${online + 1}`, type: photo.type, b64: photo.content }); if (r.ok) { cur = r.files; online++; credits.push(photo.credit); continue; } }
    const svg = sampleScene(scene++, Math.min(Math.max(s.width ?? 800, 200), 2000), Math.min(Math.max(s.height ?? 600, 120), 2000));
    const r = replaceImage(cur, s.path, { name: "sample-scene", type: "image/svg+xml", b64: Buffer.from(svg).toString("base64") }); if (r.ok) { cur = r.files; drawn++; }
  }
  if (credits.length) cur = [...cur.filter((f) => f.path !== "images/CREDITS.txt"), { path: "images/CREDITS.txt", content: Buffer.from(`Free online photos used on this site (CC0 / public domain, no attribution required):\n${SAFE_MARK}\n\n${credits.join("\n")}\n`).toString("base64"), b64: true }];
  return { files: cur, online, drawn, credits };
}
