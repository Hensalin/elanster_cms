import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import { safeFetch } from "./netguard";
import { listSections } from "./sectionstyles";
import type { Ref } from "./framerrefs";

/* Detects a reference's real design from its live page: fonts, colours, type sizes, corner radii, container widths and section
   structure. It reads the page's HTML and its stylesheets and counts what is actually used. No AI is involved, so it costs no tokens, and
   it adds facts the AI cannot guess from the reference's name and a few lines of notes (a page's real fonts and colours are the main
   difference between "inspired by" and "generic"). Only the reference's own live-demo address is fetched (through the SSRF-safe
   fetch), at most four stylesheets, and only structure is reported (never the reference's words). Results are cached for 6 hours. */

const UA = "ElansterCMS-DesignResearch/1.0 (reads a public demo page for design inspiration)";
const cache = new Map<string, { at: number; text: string }>();
const get = async (url: string, max: number) => { try { const r = await safeFetch(url, { maxBytes: max, timeoutMs: 12_000, headers: { "user-agent": UA, accept: "text/html,text/css,*/*" } }); return r.ok ? { text: r.text(), url: r.url.toString() } : null; } catch { return null; } };

const isEl = (n: AnyNode): n is Element => n.type === "tag" || n.type === "script" || n.type === "style";
const hex2 = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
const normColor = (c: string): string | null => {
  const s = c.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) { const h = m[1]; if (h.length === 3 || h.length === 4) return "#" + h.slice(0, 3).split("").map((x) => x + x).join(""); if (h.length === 6 || h.length === 8) return "#" + h.slice(0, 6); return null; }
  m = s.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
  return m ? "#" + hex2(+m[1]) + hex2(+m[2]) + hex2(+m[3]) : null;
};
const sat = (h: string) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
const top = <T,>(m: Map<T, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
const bump = <T,>(m: Map<T, number>, k: T) => m.set(k, (m.get(k) ?? 0) + 1);
const GENERIC = /^(sans-serif|serif|monospace|system-ui|ui-[\w-]+|inherit|initial|unset|-apple-system|blinkmacsystemfont|segoe ui|roboto|helvetica neue|arial|helvetica|emoji|cursive|fantasy|var\(.*)$/i;

/** What a section is made of, as structure only (no words from the page). */
function describe(html: string, kind: string, tag: string): string {
  const doc = parseDocument(html); let h = 0, links = 0, imgs = 0, svgs = 0, forms = 0, media = 0, items = 0; let h1 = false;
  const groups = new Map<string, number>();
  (function walk(n: AnyNode, depth: number) {
    if (!isEl(n)) return;
    if (/^h[1-6]$/.test(n.name)) { h++; if (n.name === "h1") h1 = true; }
    else if (n.name === "a" || n.name === "button") links++;
    else if (n.name === "img" || n.name === "picture") imgs++;
    else if (n.name === "svg") { svgs++; return; }
    else if (n.name === "form") forms++;
    else if (n.name === "video" || n.name === "iframe") media++;
    else if (n.name === "li") items++;
    const kids = n.children.filter(isEl);
    if (kids.length >= 3 && depth < 5) { const by = new Map<string, number>(); for (const k of kids) bump(by, `${k.name}.${(k.attribs.class ?? "").split(/\s+/)[0]}`); const [best] = top(by, 1); if (best && best[1] >= 3 && !/^(li|a|br|span|p)\./.test(best[0])) groups.set(best[0] + "@" + depth, best[1]); }
    n.children.forEach((c) => walk(c, depth + 1));
  })(doc.children[0] ?? doc, 0);
  const rep = top(groups, 1)[0]?.[1] ?? 0;
  const parts = [h1 ? "h1" : h ? `${h} heading${h > 1 ? "s" : ""}` : "", links ? `${links} link/button${links > 1 ? "s" : ""}` : "", imgs ? `${imgs} image${imgs > 1 ? "s" : ""}` : "", svgs ? `${svgs} vector${svgs > 1 ? "s" : ""}` : "", media ? "video/embed" : "", forms ? "form" : "", rep >= 3 ? `${rep} repeated items` : items >= 3 ? `${items} list items` : ""].filter(Boolean);
  return `${kind === "generic" ? tag : kind}: ${parts.join(", ") || "text"}`;
}

/** The design facts of a page: fonts, colours, sizes, radii, widths and section structure, counted from its HTML and stylesheets. No words from the page are reported. */
export function analyzeDesign(pageText: string, css: string[], gfonts: Set<string>, label: string): string {
  const all = css.join("\n").replace(/\/\*[\s\S]*?\*\//g, "").slice(0, 2_500_000);
  for (const m of all.matchAll(/@import[^;]*fonts\.googleapis\.com[^;]*family=([^&:;"')]+)/gi)) gfonts.add(decodeURIComponent(m[1]).replace(/\+/g, " "));
  if (!all && !gfonts.size) return "";

  const colors = new Map<string, number>(); for (const m of all.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]{5,40}\)/g)) { const c = normColor(m[0]); if (c) bump(colors, c); }
  const vars: string[] = []; for (const m of all.matchAll(/(--[\w-]+)\s*:\s*([^;}{]{1,60})/g)) { const c = normColor(m[2]); if (c && vars.length < 14 && !vars.some((v) => v.startsWith(m[1] + ":"))) vars.push(`${m[1]}: ${c}`); }
  const fonts = new Map<string, number>(); for (const m of all.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) { const f = m[1].split(",")[0].replace(/["']/g, "").trim(); if (f && !GENERIC.test(f)) bump(fonts, f); }
  for (const m of all.matchAll(/@font-face\s*\{[^}]*font-family\s*:\s*([^;}]+)/gi)) { const f = m[1].replace(/["']/g, "").trim(); if (f && !GENERIC.test(f)) bump(fonts, f); }
  const radii = new Map<string, number>(); for (const m of all.matchAll(/border-radius\s*:\s*(\d+(?:\.\d+)?(?:px|rem|em)|\d+%)/g)) bump(radii, m[1]);
  const widths = new Map<string, number>(); for (const m of all.matchAll(/max-width\s*:\s*(\d{3,4})px/g)) if (+m[1] >= 900) bump(widths, m[1] + "px");
  // The first font-size given to h1, h2 and body by a plain rule (read rule by rule, so one rule's size is never taken for another's).
  const found: Record<string, string> = {};
  for (const m of all.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const fs = m[2].match(/(?:^|;)\s*font-size\s*:\s*([^;}]+)/i)?.[1].trim(); if (!fs) continue;
    for (const s of m[1].split(",").map((x) => x.trim().toLowerCase())) if ((s === "h1" || s === "h2" || s === "body") && !found[s]) found[s] = fs;
  }
  const sizes = (["h1", "h2", "body"] as const).filter((k) => found[k]).map((k) => `${k} ${found[k]}`);
  const accent = top(colors, 40).map(([c]) => c).find((c) => sat(c) > 0.35);
  const secs = listSections(pageText).slice(0, 14).map((s, i) => `${i + 1}. ${describe(pageText.slice(s.start, s.end), s.kind, s.tag)}`);

  const lines = [
    `${label}`,
    fonts.size || gfonts.size ? `Fonts: ${[...new Set([...top(fonts, 4).map(([f]) => f), ...gfonts])].slice(0, 6).join(", ")}${gfonts.size ? " (Google Fonts, free to use)" : " (if a font is not on Google Fonts, pick the closest Google Fonts match)"}` : "",
    colors.size ? `Colours, most used first: ${top(colors, 8).map(([c, n]) => `${c} (${n}x)`).join(", ")}${accent ? `; main accent: ${accent}` : ""}` : "",
    vars.length ? `Colour variables: ${vars.join("; ")}` : "",
    sizes.length ? `Type sizes: ${sizes.join(", ")}` : "",
    radii.size ? `Corner radii: ${top(radii, 4).map(([r, n]) => `${r} (${n}x)`).join(", ")}` : "",
    widths.size ? `Container widths: ${top(widths, 3).map(([w]) => w).join(", ")}` : "",
    secs.length ? `Section structure, in order (structure only): ${secs.join("; ")}` : "",
  ].filter(Boolean);
  const text = lines.length > 1 ? lines.join("\n") : "";
  return text;
}

export async function detectReferenceDesign(ref: Pick<Ref, "preview" | "name">): Promise<string> {
  const url = ref.preview; if (!url || !/^https?:\/\//i.test(url)) return "";
  const hit = cache.get(url); if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.text;
  const page = await get(url, 1_500_000); if (!page) return "";
  const doc = parseDocument(page.text);
  const css: string[] = []; const links: string[] = []; const gfonts = new Set<string>();
  (function walk(ns: AnyNode[]) {
    for (const n of ns) {
      if (!isEl(n)) continue;
      if (n.name === "style") css.push(n.children.map((c) => (c.type === "text" ? (c as unknown as { data: string }).data : "")).join(""));
      else if (n.name === "link" && /stylesheet/i.test(n.attribs.rel ?? "") && n.attribs.href) {
        const href = n.attribs.href;
        if (/fonts\.googleapis\.com/i.test(href)) { for (const m of href.matchAll(/family=([^&:]+)/g)) gfonts.add(decodeURIComponent(m[1]).replace(/\+/g, " ")); }
        else { try { const u = new URL(href, page.url); if (/^https?:$/.test(u.protocol)) links.push(u.toString()); } catch { /* skip */ } }
      }
      walk(n.children);
    }
  })(doc.children);
  for (const l of links.slice(0, 4)) { const c = await get(l, 600_000); if (c) css.push(c.text); }
  const text = analyzeDesign(page.text, css, gfonts, `Detected from the reference's live demo page (${new URL(page.url).host}):`);
  cache.set(url, { at: Date.now(), text });
  return text;
}

/** The same facts read from a website file the client supplied (their own index.html and, optionally, its stylesheet): the look to follow. */
export function detectFromFiles(html: string, cssText = ""): string {
  const doc = parseDocument(html); const css: string[] = cssText ? [cssText] : []; const g = new Set<string>();
  (function walk(ns: AnyNode[]) {
    for (const n of ns) {
      if (!isEl(n)) continue;
      if (n.name === "style") css.push(n.children.map((c) => (c.type === "text" ? (c as unknown as { data: string }).data : "")).join(""));
      else if (n.name === "link" && /fonts\.googleapis\.com/i.test(n.attribs.href ?? "")) for (const m of (n.attribs.href as string).matchAll(/family=([^&:]+)/g)) g.add(decodeURIComponent(m[1]).replace(/\+/g, " "));
      walk(n.children);
    }
  })(doc.children);
  return analyzeDesign(html, css, g, "Detected from the client's own HTML file (this is the look to follow):");
}
