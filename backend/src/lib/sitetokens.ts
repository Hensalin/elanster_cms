import type { DraftFile } from "@/db/schema";
import { mergeStyleAttr } from "./elementstyle";

/* Blocks the CMS adds to a page (sections.ts, elements.ts) are styled with a fixed set of colour variable names (--primary, --accent,
   --text, --muted, --border, --surface, --background), each with a plain fallback. A generated site names its variables differently
   (--brand, --clr-orange, --ink ...), so the fallbacks showed: blue check marks on an orange site. siteTokens() reads the variables the
   site really defines and maps each of ours to one of them; bindTokens() puts that mapping on the added block's root element, so the
   block follows the site's own palette (and its dark mode, because it points at the variable, not at a copy of its value). */

const WANT: Record<string, { groups: string[][]; skip?: RegExp }> = {
  primary: { groups: [["primary"], ["brand"], ["accent"], ["orange", "blue", "green", "red", "purple", "teal", "main"], ["cta"]], skip: /hover|light|soft|tint|bg|^on-|-on-|text|dark/ },
  accent: { groups: [["accent"], ["primary"], ["brand"], ["orange", "blue", "green", "red", "teal"]], skip: /hover|light|soft|tint|bg|^on-|-on-|text|dark/ },
  text: { groups: [["text", "ink"], ["foreground", "fg"], ["dark", "black"]], skip: /muted|light|soft|inverse|secondary|subtle|^on-|-on-|hover/ },
  muted: { groups: [["muted"], ["gray", "grey"], ["subtle", "secondary", "meta"]], skip: /bg|background|border|hover|dark/ },
  border: { groups: [["border"], ["line", "divider", "outline", "stroke"]], skip: /dark|hover|focus/ },
  surface: { groups: [["surface"], ["card", "panel"], ["soft", "cream", "alt", "light"]], skip: /dark|hover|text|border/ },
  background: { groups: [["background", "bg"], ["paper", "canvas", "white"]], skip: /alt|soft|surface|card|dark|hover|overlay|primary|accent|brand/ },
};

function definedVars(files: DraftFile[], page: string): string[] {
  const html = files.find((f) => f.path === page && !f.b64)?.content ?? "";
  const css: string[] = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  const href = html.match(/<link[^>]+rel=["']?stylesheet[^>]*>/gi)?.map((l) => l.match(/href=["']([^"']+)["']/i)?.[1]).filter((h): h is string => !!h && !/^([a-z]+:|\/\/)/i.test(h)) ?? [];
  for (const h of href) {
    const dir = page.includes("/") ? page.slice(0, page.lastIndexOf("/") + 1) : ""; const out: string[] = [];
    for (const s of (dir + h.split(/[?#]/)[0]).split("/")) { if (s === "." || s === "") continue; if (s === "..") out.pop(); else out.push(s); }
    const f = files.find((x) => x.path === out.join("/") && !x.b64); if (f) css.push(f.content);
  }
  const names = new Set<string>();
  // Only variables that hold a colour count (a spacing or font variable must never be taken for a colour).
  for (const m of css.join("\n").matchAll(/(--[\w-]+)\s*:\s*([^;}{]{1,80})/g)) if (/^\s*(#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|var\(--)/i.test(m[2])) names.add(m[1]);
  return [...names];
}

/** { "--primary": "var(--brand)", ... } for the colour variables our blocks use that the site does not define under that name. */
export function siteTokens(files: DraftFile[], page: string): Record<string, string> {
  const names = definedVars(files, page); const have = new Set(names); const out: Record<string, string> = {};
  for (const [token, { groups, skip }] of Object.entries(WANT)) {
    if (have.has(`--${token}`)) continue;
    let pick: string | undefined;
    for (const g of groups) {
      pick = names.find((n) => { const bare = n.slice(2).toLowerCase(); return !(skip && skip.test(bare)) && g.some((w) => new RegExp(`(^|-)${w}(-|$)`).test(bare)); });
      if (pick) break;
    }
    if (pick) out[`--${token}`] = `var(${pick})`;
  }
  return out;
}

/** Puts the mapping on the first (root) element of an added block. */
export function bindTokens(html: string, tokens: Record<string, string>): string {
  if (!Object.keys(tokens).length) return html;
  return html.replace(/^\s*<[a-zA-Z][\w-]*(?:"[^"]*"|'[^']*'|[^'">])*>/, (tag) => mergeStyleAttr(tag, tokens));
}
