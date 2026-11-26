import type { DraftFile } from "@/db/schema";
import { mainAccent, recolorSite } from "./clonebrand";
import { readThemeVars, setThemeVars } from "./theme";

/* Design safety that does not need the AI: make the client's brand colour the site's main accent, and find the
   obvious contrast failures the model still writes (dark text on a dark header, pale text on a pale card).
   These are static facts read from the draft's own CSS, so they cost no tokens and run on every check. A real
   rendered check (rendercheck.ts) catches what CSS alone cannot. */

export type Rgb = { r: number; g: number; b: number; a: number };
const NAMED: Record<string, [number, number, number]> = {
  white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255], gray: [128, 128, 128], grey: [128, 128, 128],
  transparent: [0, 0, 0],
};

export function parseColor(input: string): Rgb | null {
  const s = input.trim().toLowerCase();
  const n = NAMED[s]; if (n) return { r: n[0], g: n[1], b: n[2], a: s === "transparent" ? 0 : 1 };
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1]; if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split("").map((x) => x + x).join("");
    if (h.length === 6 || h.length === 8) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    return null;
  }
  m = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(s);
  if (m) { const a = m[4] === undefined ? 1 : m[5] === "%" ? +m[4] / 100 : +m[4]; return { r: Math.min(255, +m[1]), g: Math.min(255, +m[2]), b: Math.min(255, +m[3]), a: Math.max(0, Math.min(1, a)) }; }
  return null;
}
const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = (c: Rgb) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
export function contrastRatio(fg: Rgb, bg: Rgb): number {
  const a = fg.a < 1 ? { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 } : fg;
  const l1 = luminance(a), l2 = luminance(bg); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export type ContrastIssue = { where: string; selector: string; fg: string; bg: string; ratio: number; need: number };
const cssSources = (files: DraftFile[]) => {
  const out: { where: string; css: string }[] = [];
  for (const f of files) if (!f.b64 && /\.css$/i.test(f.path)) out.push({ where: f.path, css: f.content });
  for (const f of files) if (!f.b64 && /\.html?$/i.test(f.path)) for (const m of f.content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) out.push({ where: `${f.path} <style>`, css: m[1] });
  return out;
};
const decl = (body: string, name: string) => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, "i").exec(body)?.[1]?.trim() ?? "";

/** Rules that set both a text colour and a solid background: the pairs a model usually gets wrong. */
export function contrastIssues(files: DraftFile[]): ContrastIssue[] {
  const issues: ContrastIssue[] = [];
  const scan = (where: string, css: string) => {
    const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = m[1].replace(/\s+/g, " ").trim(); const body = m[2];
      if (!selector || selector.startsWith("@") || selector.length > 180) continue;
      const fgRaw = decl(body, "color"); const bgRaw = decl(body, "background-color") || decl(body, "background");
      if (!fgRaw || !bgRaw || /url\(|gradient\(|var\(/i.test(bgRaw)) continue;
      const fg = parseColor(fgRaw), bg = parseColor(bgRaw); if (!fg || !bg || bg.a < 1) continue;
      const ratio = contrastRatio(fg, bg);
      const size = parseFloat(/(?:^|;)\s*font-size\s*:\s*([\d.]+)px/i.exec(body)?.[1] ?? "0");
      const weight = parseInt(/(?:^|;)\s*font-weight\s*:\s*(\d+)/i.exec(body)?.[1] ?? "400", 10);
      const need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
      if (ratio < need - 0.05) issues.push({ where, selector, fg: fgRaw, bg: bgRaw, ratio: +ratio.toFixed(2), need });
      if (issues.length >= 24) return;
    }
  };
  for (const s of cssSources(files)) scan(s.where, s.css);
  // inline styles, where builders often put a one-off colour
  for (const f of files) {
    if (f.b64 || !/\.html?$/i.test(f.path)) continue;
    for (const m of f.content.matchAll(/\sstyle\s*=\s*(["'])([^"']*)\1/gi)) {
      const body = m[2]; const fgRaw = decl(body, "color"), bgRaw = decl(body, "background-color") || decl(body, "background");
      if (!fgRaw || !bgRaw || /url\(|gradient\(|var\(/i.test(bgRaw)) continue;
      const fg = parseColor(fgRaw), bg = parseColor(bgRaw); if (!fg || !bg || bg.a < 1) continue;
      const ratio = contrastRatio(fg, bg); if (ratio < 4.45) issues.push({ where: `${f.path} inline`, selector: "(inline style)", fg: fgRaw, bg: bgRaw, ratio: +ratio.toFixed(2), need: 4.5 });
      if (issues.length >= 24) break;
    }
  }
  return issues;
}

/** Set the client's exact colour as the site's accent, using named variables when the site has them and replacing the
    reference's main saturated colour when it does not. A colour that is only mentioned in a comment is not enough. */
export function enforceBrand(files: DraftFile[], hex: string): { files: DraftFile[]; notes: string[] } {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { files, notes: [] };
  const notes: string[] = []; let out = files;
  const names = Object.keys(readThemeVars(out)).filter((n) => /primary|accent|brand/i.test(n) && !/(text|ink|bg|background|font|radius|shadow)/i.test(n));
  if (names.length) {
    const r = setThemeVars(out, Object.fromEntries(names.slice(0, 4).map((n) => [n, hex])));
    if (r.ok) out = r.files;
  }
  const accent = mainAccent(out);
  if (accent && accent.toLowerCase() !== hex.toLowerCase()) {
    const r = recolorSite(out, hex); out = r.files; notes.push(...r.notes);
  }
  const used = out.some((f) => !f.b64 && /\.(css|html?)$/i.test(f.path) && f.content.toLowerCase().includes(hex.toLowerCase()));
  if (!used) {
    const r = setThemeVars(out, { "--brand": hex, "--primary": hex, "--accent": hex });
    if (r.ok) out = r.files;
    notes.push(`Your brand colour ${hex} is set as a brand variable. If no element uses it, click the element you want coloured.`);
  }
  return { files: out, notes };
}

export function brandCheck(files: DraftFile[], hex: string): { status: "ok" | "warn" | "fail"; detail: string } {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { status: "ok", detail: "No brand colour was given." };
  const used = files.some((f) => !f.b64 && /\.(css|html?)$/i.test(f.path) && f.content.toLowerCase().includes(hex.toLowerCase()));
  if (!used) return { status: "fail", detail: `Your brand colour ${hex} is not used anywhere in the styles. The AI ignored it; use “Full check and polish” or click an element to colour it.` };
  const accent = mainAccent(files);
  if (accent && accent.toLowerCase() !== hex.toLowerCase()) return { status: "warn", detail: `Your colour ${hex} appears, but the site's main accent is ${accent}. Check the header, buttons and links.` };
  return { status: "ok", detail: `Your brand colour ${hex} is the site's main accent.` };
}
