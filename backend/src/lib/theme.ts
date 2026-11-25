import type { DraftFile } from "@/db/schema";

/* Global brand styles. The editor writes one small, marked <style> block into each page's <head>:
   :root{--primary:#…;--font:…}. Because the block is last in the head, it overrides the site's own
   variables without touching the original CSS, and History can undo it like any other change.
   Every variable name and value is checked here before it becomes CSS. */

const NAME = /^--[a-z0-9][a-z0-9-]{0,39}$/i;
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|transparent|currentColor|white|black)$/i;
const SIZE = (max: number) => (v: string) => /^\d{1,3}(\.\d{1,2})?(px|rem|em|%)$/.test(v) && parseFloat(v) <= max;
const SHORT = (max: number) => (v: string) => { const p = v.trim().split(/\s+/); return p.length >= 1 && p.length <= 4 && p.every((x) => x === "auto" || SIZE(max)(x)); };
const FONT = (v: string) => v.length <= 120 && /^[A-Za-z0-9\s,'"-]+$/.test(v) && /[A-Za-z]/.test(v) && !/url\(/i.test(v);
const PLAIN = (v: string) => v.length <= 120 && /^[A-Za-z0-9\s.,%()#+\-/'"]+$/.test(v) && !/url\s*\(|expression\s*\(/i.test(v);
const BLOCK = /<style\s+data-el-theme="1"[^>]*>([\s\S]*?)<\/style>/i;

type Res = { ok: true; files: DraftFile[] } | { ok: false; error: string };

function okValue(name: string, raw: string): boolean {
  const v = raw.trim(); if (!v) return true;                       // empty = remove this override
  if (/color|bg|background|ink|text|surface|border|line|accent|primary|brand|paper/i.test(name)) return COLOR.test(v);
  if (/font|family|typeface/i.test(name)) return FONT(v);
  if (/radius|round/i.test(name)) return SIZE(200)(v);
  if (/space|gap|gutter|pad|margin/i.test(name)) return SHORT(300)(v);
  return PLAIN(v);
}

function parseRoot(body: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of body.split(";")) {
    const c = part.indexOf(":"); if (c <= 0) continue;
    const name = part.slice(0, c).trim(), value = part.slice(c + 1).trim();
    if (NAME.test(name) && value) out.set(name, value);
  }
  return out;
}

/** The CSS variables currently set on the pages (useful for showing the brand panel's starting values). */
export function readThemeVars(files: DraftFile[]): Record<string, string> {
  const all = files.filter((f) => !f.b64).map((f) => f.content).join("\n");
  const out: Record<string, string> = {};
  for (const m of all.matchAll(/:root\s*\{([^}]*)\}/gi)) for (const [k, v] of parseRoot(m[1])) out[k] = v;
  return out;
}

/** Adds or removes brand variables on every page. An empty value clears that variable from the override block. */
export function setThemeVars(files: DraftFile[], values: Record<string, string>): Res {
  const clean: Record<string, string> = {};
  for (const [name, raw] of Object.entries(values)) {
    if (!NAME.test(name)) return { ok: false, error: `“${name}” is not a style name.` };
    const v = String(raw).trim();
    if (v && !okValue(name, v)) return { ok: false, error: `“${v.slice(0, 40)}” is not a safe value for ${name}.` };
    clean[name] = v;
  }
  if (!Object.keys(clean).length) return { ok: false, error: "Nothing to change." };

  const html = files.find((f) => !f.b64 && /\.html?$/i.test(f.path)); if (!html) return { ok: false, error: "No pages were found to style." };
  const current = parseRoot(BLOCK.exec(html.content)?.[1] ?? "");
  for (const [k, v] of Object.entries(clean)) { if (v) current.set(k, v); else current.delete(k); }
  const css = [...current].map(([k, v]) => `${k}:${v}`).join(";");
  const style = `<style data-el-theme="1">:root{${css}}</style>`;
  return { ok: true, files: files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    let c = f.content;
    if (BLOCK.test(c)) c = c.replace(BLOCK, style);
    else if (/<head\b[^>]*>/i.test(c)) c = c.replace(/(<head\b[^>]*>)/i, `$1${style}`);
    else c = style + c;
    return c === f.content ? f : { ...f, content: c };
  }) };
}
