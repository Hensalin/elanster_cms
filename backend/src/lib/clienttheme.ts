import type { DraftFile } from "@/db/schema";
import { mainAccent } from "./clonebrand";

/* The CLIENT'S THEME (product index section 12): their own colours, type, shape and motion. When it is given it WINS over the reference:
   the reference gives the composition (sections, layouts, components), the theme gives how it looks and moves. themeCheck() proves the
   built site really uses it: every colour of the palette, no foreign hue, the requested effects present and the forbidden ones absent. */

export const COLOUR_ROLES = ["primary", "primary dark", "secondary", "highlight", "background", "surface", "dark band", "text", "muted", "border"] as const;
export type ColourRole = (typeof COLOUR_ROLES)[number];
export type ClientTheme = {
  colours: Partial<Record<ColourRole, string>>; gradient: string; headingFont: string; bodyFont: string; headingWeight: string; radius: string; shadows: string;
  /** only: true = use these effects and nothing else; false = these are required, and the reference's other motion may stay */
  motion: { overall: string; speed: string; use: string[]; never: string[]; only: boolean };
  /** what the client's page uses for type and shape, offered but not applied (a homepage theme takes colours and motion; the reference keeps its look) */
  pageType?: string;
};

/** The motion effects a client can ask for, how the builder makes each one, and how the check finds it in the files. */
export const EFFECTS: { id: string; names: RegExp; how: string; find: (html: string, css: string, js: string) => boolean }[] = [
  { id: "fade-up reveal", names: /fade|reveal|rise/i, how: 'kit "reveal": data-reveal="rise" or "fade" on headings, text and pictures', find: (h) => /data-reveal=/.test(h) },
  { id: "staggered cards", names: /stagger|one after another|cascade/i, how: 'kit "stagger": data-stagger on every card row and list', find: (h) => /data-stagger=/.test(h) },
  { id: "word-by-word heading", names: /word|letter|split|text reveal/i, how: "each word of the hero heading in its own span that rises in turn (CSS animation-delay, or the splitting library)", find: (h, c, j) => /class="[^"]*\b(word|split|char)\b|data-split|data-splitting/.test(h) || /splitting|SplitType/i.test(j) || /\.word\b[^{]*\{[^}]*animation/.test(c) },
  { id: "parallax picture", names: /parallax/i, how: 'kit "parallax": data-parallax="0.15" on the hero picture wrapper', find: (h) => /data-parallax=/.test(h) },
  { id: "marquee strip", names: /marquee|ticker|scrolling strip|logo strip/i, how: 'kit "marquee": data-marquee with a .marquee-track', find: (h) => /data-marquee/.test(h) },
  { id: "floating cards", names: /float|bob/i, how: "a slow up-and-down @keyframes on the floating cards (6 s, ease-in-out, staggered delays)", find: (_h, c) => /@keyframes\s+[\w-]*(float|bob)[\w-]*/i.test(c) && /animation\s*:[^;]*(float|bob)/i.test(c) },
  { id: "hover lift", names: /hover|lift/i, how: "cards and buttons move up 2-4px with a deeper shadow on :hover", find: (_h, c) => /:hover[^{]*\{[^}]*translateY\(\s*-/i.test(c) },
  { id: "number count-up", names: /count/i, how: 'kit "counters": data-count on real numbers only', find: (h) => /data-count\b/.test(h) },
  { id: "sticky steps", names: /sticky|stepper|steps/i, how: 'kit "stepper": a sticky list of steps beside scrolling panels', find: (h) => /data-stepper/.test(h) },
  { id: "typing chat", names: /typing|typewriter/i, how: 'kit "typing": data-typing chat', find: (h) => /data-typing/.test(h) },
  { id: "smooth scroll", names: /smooth/i, how: "html { scroll-behavior: smooth } (or the lenis library)", find: (_h, c, j) => /scroll-behavior\s*:\s*smooth/i.test(c) || /lenis/i.test(j) },
  { id: "tilt on hover", names: /tilt/i, how: "cards rotate a few degrees in 3D under the pointer (perspective + rotateX/rotateY)", find: (_h, c, j) => /rotate[XY]\(/.test(c + j) && /perspective/.test(c + j) },
];
const effectOf = (s: string) => EFFECTS.find((e) => e.names.test(s));

const hexOf = (s: string) => { const m = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(s ?? ""); if (!m) return ""; const h = m[1].toLowerCase(); return `#${h.length === 3 ? h.split("").map((c) => c + c).join("") : h}`; };

/** Reads section 12 of the index: "- Role: #hex" lines under ### Colours, ### Type and shape, ### Motion (with "Use these effects" and "Never use" lists). */
export function parseTheme(kv: Record<string, string>, lists: Record<string, string[]>): ClientTheme {
  const get = (...names: string[]) => { for (const n of names) { const k = Object.keys(kv).find((x) => x.startsWith(n)); if (k !== undefined) return (kv[k] ?? "").replace(/<[^>]*>/g, "").trim(); } return ""; };
  const lst = (...names: string[]) => { for (const n of names) { const k = Object.keys(lists).find((x) => x.startsWith(n)); if (k !== undefined) return lists[k].map((s) => s.replace(/<[^>]*>/g, "").trim()).filter(Boolean); } return []; };
  const colours: ClientTheme["colours"] = {};
  // each "- Role: #hex" line by the start of its name ("primary dark" is checked before "primary")
  const ROLE_KEYS: [ColourRole, RegExp][] = [["primary dark", /^primary dark/], ["primary", /^(primary|main colou?r)/], ["secondary", /^(secondary|second colou?r)/], ["highlight", /^(highlight|light accent)/], ["background", /^background/],
    ["surface", /^surface/], ["dark band", /^dark/], ["text", /^text/], ["muted", /^muted/], ["border", /^border/]];
  for (const [k, v] of Object.entries(kv)) { const role = ROLE_KEYS.find(([, re]) => re.test(k))?.[0]; const h = hexOf(v); if (role && h && !colours[role]) colours[role] = h; }
  const split = (s: string) => s.split(/[,;\n]+/).map((x) => x.trim()).filter((x) => x && !/^-+$/.test(x));
  return {
    colours, gradient: get("gradient"), headingFont: get("heading font", "fonts you already use", "fonts"), bodyFont: get("body font"),
    headingWeight: get("heading weight"), radius: get("corner radius", "radius"), shadows: get("shadows"),
    motion: { overall: get("overall"), speed: get("speed"), use: [...lst("use these effects", "use"), ...split(get("use these effects"))], never: [...lst("never use", "never"), ...split(get("never use"))], only: /^y/i.test(get("only these effects")) },
  };
}

export const hasTheme = (t: ClientTheme | null | undefined): t is ClientTheme => !!t && (!!t.colours.primary || t.motion.use.length > 0 || t.motion.never.length > 0 || /none/i.test(t.motion.overall));

/** The theme as orders for the build: exact :root tokens, type, shape, and the motion to use and never use. */
export function themeRules(t: ClientTheme): string {
  const c = t.colours; const lines: string[] = [];
  const tokens = ([["--accent", c.primary], ["--accent-dark", c["primary dark"]], ["--accent-2", c.secondary], ["--accent-light", c.highlight], ["--bg", c.background], ["--surface", c.surface], ["--bg-dark", c["dark band"]], ["--ink", c.text], ["--muted", c.muted], ["--line", c.border]] as const).filter(([, v]) => v);
  if (tokens.length) lines.push(`- Put these in :root of css/style.css and use ONLY them for colour (no other hue; tints and transparency of these are fine): ${tokens.map(([k, v]) => `${k}: ${v}`).join("; ")}.${c.primary ? ` The motion kit also reads --accent, so it follows ${c.primary}.` : ""}`);
  if (t.gradient) lines.push(`- Gradient (only where the reference uses one): ${t.gradient}.`);
  if (t.headingFont || t.bodyFont) lines.push(`- Fonts: headings ${t.headingFont || "as body"}, body ${t.bodyFont || t.headingFont}${t.headingWeight ? `, heading weight ${t.headingWeight}` : ""} (load a Google font with only these weights; a system font such as Trebuchet MS is used as a font stack, not downloaded).`);
  if (t.radius) lines.push(`- Corner radius: ${t.radius} for cards and panels; buttons follow it.`);
  if (t.shadows) lines.push(`- Shadows: ${t.shadows}.`);
  // what the theme leaves open is the reference's: its type is most of its look (an earlier build that took the client's Trebuchet MS and 14px corners lost it)
  if (!t.headingFont && !t.bodyFont) lines.push("- Type: the REFERENCE's own fonts, sizes, weights and letter-spacing (MEASURED above: load them from Google Fonts, the closest match when a font is not there), including its label style (for example small uppercase monospace) and its button text style.");
  if (!t.radius) lines.push("- Corners and buttons: the REFERENCE's own radius and button shape.");
  if (t.colours.primary) lines.push("- Where the reference uses its own accent or a dark/light ground, put the matching theme colour there; where it has a signature picture or art (a metal canvas, a gradient), keep it and tint it with the theme colours (the kit's art reads --art-light, --art-mid, --art-dark).");
  const m = t.motion;
  if (/none/i.test(m.overall)) lines.push("- Motion: NONE. No entrance animations, no marquee, no floating; only colour changes on hover and focus.");
  else {
    if (m.overall || m.speed) lines.push(`- Motion overall: ${m.overall || "as the reference"}${m.speed ? `, ${m.speed} speed` : ""}.`);
    const use = m.use.map((u) => ({ u, e: effectOf(u) })); const never = m.never.map((u) => ({ u, e: effectOf(u) }));
    if (use.length) lines.push(`- ${m.only ? "Use ONLY these effects (no other motion, even where the reference has it)" : "Use all of these effects (the reference's other motion may stay where it fits)"}:\n${use.map(({ u, e }) => `  - ${u}${e ? `: ${e.how}` : ""}`).join("\n")}`);
    if (never.length) lines.push(`- Never use: ${never.map(({ u }) => u).join(", ")} (even where the reference does).`);
  }
  return `THE CLIENT'S THEME (from their product index; it WINS over the reference and over the defaults above: take the reference's composition, and this theme's colours, type, shape and motion)\n${lines.join("\n")}`;
}

type Check = { id: string; label: string; status: "ok" | "warn" | "fail"; detail: string };
/** Proves the built site uses the client's theme. */
export function themeCheck(files: DraftFile[], t: ClientTheme): Check[] {
  const own = files.filter((f) => !f.b64 && !/^css\/kit\.css$|^js\/kit\.js$|(^|\/)vendor\//i.test(f.path));
  const css = own.filter((f) => /\.css$/i.test(f.path)).map((f) => f.content).join("\n") + own.filter((f) => /\.html?$/i.test(f.path)).map((f) => (f.content.match(/<style[\s\S]*?<\/style>|style="[^"]*"/gi) ?? []).join("\n")).join("\n");
  const html = own.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.content).join("\n");
  const js = own.filter((f) => /\.js$/i.test(f.path)).map((f) => f.content).join("\n") + files.filter((f) => /^js\/vendor\//.test(f.path)).map((f) => f.path).join("\n");
  const out: Check[] = []; const lc = css.toLowerCase();
  const pal = Object.entries(t.colours) as [ColourRole, string][];
  if (pal.length) {
    const missing = pal.filter(([, v]) => !lc.includes(v));
    out.push({ id: "theme-palette", label: "Every colour of your palette is used", status: missing.length ? "warn" : "ok", detail: missing.length ? `Not in the styles: ${missing.map(([r, v]) => `${r} ${v}`).join(", ")}.` : `All ${pal.length} colours are in the styles.` });
    const accent = mainAccent(own.filter((f) => /\.(css|html?)$/i.test(f.path)));
    if (t.colours.primary) out.push({ id: "theme-primary", label: "Your primary colour is the main accent", status: accent && accent !== t.colours.primary ? "fail" : "ok", detail: accent && accent !== t.colours.primary ? `The most used colour is ${accent}, not your primary ${t.colours.primary}.` : `${t.colours.primary} is the main accent.` });
    // a saturated colour used three or more times that is not in the palette is a foreign hue (often the reference's own colour)
    const allowed = new Set(pal.map(([, v]) => v)); const count = new Map<string, number>();
    for (const m of css.replace(/var\(\s*--[\w-]+\s*,\s*#[0-9a-f]{3,6}\s*\)/gi, "").matchAll(/#[0-9a-f]{6}\b/gi)) { const h = m[0].toLowerCase(); if (!allowed.has(h)) count.set(h, (count.get(h) ?? 0) + 1); }
    const sat = (h: string) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
    const foreign = [...count].filter(([h, n]) => n >= 3 && sat(h) > 0.45).map(([h, n]) => `${h} (${n}x)`);
    out.push({ id: "theme-foreign", label: "No colour outside your palette", status: foreign.length ? "warn" : "ok", detail: foreign.length ? `Used often but not in your palette: ${foreign.join(", ")}. Replace them with palette colours or their tints.` : "Only your palette (and its tints) is used." });
  }
  if (t.headingFont) { const f = t.headingFont.split(",")[0].trim(); out.push({ id: "theme-font", label: "Your heading font is used", status: f && !new RegExp(f.replace(/[^\w ]/g, "").replace(/ /g, "[ +]"), "i").test(css + html) ? "warn" : "ok", detail: `${f}.` }); }
  const m = t.motion;
  if (/none/i.test(m.overall)) {
    const moving = /data-(reveal|stagger|marquee|parallax|typing)=?/.test(html) || /animation\s*:\s*(?!none)[^;]*\d/i.test(css);
    out.push({ id: "theme-motion-none", label: "No motion, as you asked", status: moving ? "fail" : "ok", detail: moving ? "The site still animates." : "Nothing moves except hover and focus colours." });
  } else {
    for (const u of m.use) { const e = effectOf(u); if (!e) { out.push({ id: `theme-use`, label: `Effect "${u}"`, status: "warn", detail: "This effect is not one the CMS can check; look at the site." }); continue; }
      const ok = e.find(html, css, js); out.push({ id: `theme-use-${e.id.replace(/\W+/g, "-")}`, label: `Uses ${e.id}`, status: ok ? "ok" : "fail", detail: ok ? "Found in the site." : `You asked for it, but it is not in the site. Add it: ${e.how}.` }); }
    for (const u of m.never) { const e = effectOf(u); if (!e) continue;
      const found = e.find(html, css, js); out.push({ id: `theme-never-${e.id.replace(/\W+/g, "-")}`, label: `No ${e.id}`, status: found ? "fail" : "ok", detail: found ? `You said never use ${e.id}, but the site has it. Remove it.` : "Not used, as you asked." }); }
  }
  return out;
}

/* ---- the theme of a page the client already has (their homepage HTML): what they mean by "my theme" ---- */
const lum = (h: string) => (parseInt(h.slice(1, 3), 16) * 0.2126 + parseInt(h.slice(3, 5), 16) * 0.7152 + parseInt(h.slice(5, 7), 16) * 0.0722) / 255;
const satOf = (h: string) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };

/** Reads the colours, type, shape and motion of an HTML page: its CSS variables, what its buttons, body, dark bands and tinted panels really use. */
export function themeFromHtml(html: string): ClientTheme {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const js = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n") + [...html.matchAll(/<script[^>]+src="([^"]+)"/gi)].map((m) => m[1]).join("\n");
  const vars: Record<string, string> = {};
  for (const m of css.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) vars[m[1].toLowerCase()] = hexOf(m[2]);
  const resolve = (v: string) => { const r = /var\(\s*--([\w-]+)/i.exec(v ?? ""); return r ? vars[r[1].toLowerCase()] ?? "" : hexOf(v ?? ""); };
  const rules = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
  const decl = (selRe: RegExp, prop: string) => { for (const r of rules) if (selRe.test(r.sel)) { const d = new RegExp(`(?:^|;|\s)${prop}\s*:\s*([^;]+)`, "i").exec(r.body); if (d) return d[1].trim(); } return ""; };
  // how often each colour is really used (as a variable or a literal) outside its own definition
  const uses = new Map<string, number>(); const bump = (h: string, n = 1) => { if (h) uses.set(h, (uses.get(h) ?? 0) + n); };
  for (const m of css.matchAll(/var\(\s*--([\w-]+)/gi)) bump(vars[m[1].toLowerCase()] ?? "");
  for (const m of css.replace(/--[\w-]+\s*:\s*#[0-9a-f]{3,6}/gi, "").matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)) bump(hexOf(m[0]));
  for (const m of html.matchAll(/style="[^"]*?(#[0-9a-f]{6}|var\(--[\w-]+\))/gi)) bump(resolve(m[1]));
  const backgrounds = rules.map((r) => /background(?:-color)?\s*:\s*([^;]+)/i.exec(r.body)?.[1] ?? "").map((v) => { const all = [...v.matchAll(/var\(--[\w-]+\)|#[0-9a-f]{3,6}\b/gi)].map((x) => resolve(x[0])).filter(Boolean); return all[all.length - 1] ?? ""; }).filter(Boolean);
  const byUse = (hs: string[]) => [...new Set(hs)].sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0));
  const named = (re: RegExp) => Object.entries(vars).find(([k]) => re.test(k))?.[1] ?? "";
  const colours: ClientTheme["colours"] = {};
  colours.primary = resolve(decl(/\.btn-primary\b(?!:)|\.button-primary\b|\.cta\b/, "background(?:-color)?")) || named(/primary|brand|accent/) || byUse(Object.values(vars).filter((h) => satOf(h) > 0.4 && lum(h) > 0.15 && lum(h) < 0.8))[0] || "";
  colours.background = resolve(decl(/^body\b/, "background(?:-color)?")) || "#ffffff";
  colours.text = resolve(decl(/^body\b/, "color")) || named(/^ink|^text|fg/);
  const darks = byUse(backgrounds.filter((h) => lum(h) < 0.12)); if (darks[0]) colours["dark band"] = darks[0];
  const tints = byUse(backgrounds.filter((h) => lum(h) > 0.85 && h !== "#ffffff" && h !== colours.background)); if (tints[0]) colours.surface = tints[0];
  colours.muted = named(/muted|subtle|grey|gray/) || "";
  colours.border = named(/^line|border|stroke|divider/) || "";
  // a second brand colour is a deep saturated one (a navy beside a violet); a light saturated one is the highlight used on dark grounds
  const second = byUse(Object.values(vars).filter((h) => h !== colours.primary && h !== colours["dark band"] && satOf(h) > 0.4 && lum(h) < 0.4));
  if (second[0]) colours.secondary = second[0];
  const light = byUse(Object.values(vars).filter((h) => h !== colours.primary && satOf(h) > 0.4 && lum(h) >= 0.4 && lum(h) < 0.85 && h !== colours.border && h !== colours.surface));
  if (light[0]) colours.highlight = light[0];
  for (const k of Object.keys(colours) as ColourRole[]) if (!colours[k]) delete colours[k];
  const fam = (v: string) => v.split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean).join(", ");
  const bodyFont = fam(decl(/^body\b/, "font-family")); const headFont = fam(decl(/^h1\b|^h1,|\bh1\b/, "font-family")) || bodyFont;
  const radius = vars.radius ? "" : decl(/\.card\b/, "border-radius");
  const rad = (/--radius\s*:\s*([^;]+)/i.exec(css)?.[1] ?? radius).trim();
  const shadowCount = (css.match(/box-shadow\s*:/gi) ?? []).length;
  const found = EFFECTS.filter((e) => e.find(html, css, js)).map((e) => e.id);
  const keyframes = (css.match(/@keyframes/gi) ?? []).length;
  const grad = /(radial|linear)-gradient\([^;]+\)/i.exec(decl(/\.hero\b/, "background") || "")?.[0] ?? "";
  return {
    colours, gradient: grad ? `as on your page: ${grad.replace(/var\(--([\w-]+)\)/g, (_m, n: string) => vars[n.toLowerCase()] ?? n)}` : "",
    // a homepage gives its COLOURS and MOTION; its type and shape are offered (pageType) but left empty, so the reference keeps its look
    headingFont: "", bodyFont: "", headingWeight: "", radius: "", shadows: "",
    motion: { overall: keyframes || found.length > 3 ? "lively" : "calm", speed: "normal", use: found, never: [], only: false },
    pageType: [headFont && `font ${headFont.split(",")[0]}`, rad && `corners ${rad}`, shadowCount ? "soft shadows" : ""].filter(Boolean).join(", "),
  };
}

/** Section 12 of the product index, written from a theme. */
export function themeMarkdown(t: ClientTheme, source = ""): string {
  const c = t.colours; const row = (label: string, v?: string) => `- ${label}: ${v ?? ""}`;
  return [`## 12. Theme (your colours, type and motion: these WIN over the reference)`, source ? `<!-- Read from ${source}. Change any line; add effects under Motion. -->` : "",
    "### Colours", row("Primary (buttons, links, highlights)", c.primary), row("Primary dark (hover and pressed)", c["primary dark"]), row("Secondary (a second accent, optional)", c.secondary), row("Highlight (light accent on dark grounds, optional)", c.highlight),
    row("Background (the page)", c.background), row("Surface (cards and panels)", c.surface), row("Dark band (dark sections and footer)", c["dark band"]), row("Text", c.text), row("Muted text", c.muted), row("Border", c.border), row("Gradient (optional)", t.gradient),
    "### Type and shape", "<!-- Left empty: the reference's fonts, corners and shadows are used." + (t.pageType ? ` Your page uses ${t.pageType}; write them below to use them instead.` : "") + " -->", row("Heading font", t.headingFont), row("Body font", t.bodyFont), row("Heading weight", t.headingWeight), row("Corner radius", t.radius), row("Shadows", t.shadows),
    "### Motion", row("Overall", t.motion.overall), row("Speed", t.motion.speed), "- Use these effects:", ...t.motion.use.map((u) => `  - ${u}`), `- Only these effects: ${t.motion.only ? "yes" : "no"}`, "- Never use:", ...t.motion.never.map((u) => `  - ${u}`),
  ].filter((x) => x !== "").join("\n");
}
