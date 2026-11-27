import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { DraftFile } from "@/db/schema";
import { htmlPages } from "./pagemanager";

/* The "AI look" check. Generic AI-made websites share a few tells: text filled with a gradient, glowing shadows, floating decorative blobs and icons, the same card
   grid repeated in every section, a small pill or label above every heading, emoji used as icons, oversized rounded corners and soft shadows everywhere. This counts
   them in the draft's own files (no AI, no tokens), so a generated site that slipped into that look is flagged with what to change. A reference that really uses one
   of these will show a warning too: it is a prompt to look, not a ban. */

type Result = { id: string; group: "Design"; status: "ok" | "warn"; label: string; detail: string };
/** Real emoji only: characters drawn as emoji by default, or text symbols forced into emoji by U+FE0F. ©, ®, ™ and arrows are text and are not counted. */
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/gu;
const isEl = (n: AnyNode): n is Element => n.type === "tag";
const kids = (e: Element) => e.children.filter(isEl);
const walk = (ns: AnyNode[], f: (e: Element) => void) => { for (const n of ns) { if (!isEl(n)) continue; f(n); walk(n.children, f); } };

export function designChecks(files: DraftFile[]): Result[] {
  const css = files.filter((f) => !f.b64 && /\.css$/i.test(f.path) && !/\/vendor\//.test(f.path)).map((f) => f.content).join("\n") + "\n" + htmlPages(files).map((f) => (f.content.match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? []).join("\n")).join("\n");
  const out: Result[] = [];
  const add = (id: string, label: string, bad: boolean, detail: string, ok: string) => out.push({ id: `slop-${id}`, group: "Design", status: bad ? "warn" : "ok", label, detail: bad ? detail : ok });
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));

  const gradText = rules.filter((r) => /background-clip\s*:\s*text/i.test(r.body) && /gradient/i.test(r.body + css.slice(0, 0)));
  add("gradient-text", "No text filled with a gradient", gradText.length > 0, `${gradText.length} rule(s) fill text with a gradient (${gradText.slice(0, 2).map((r) => r.sel.slice(0, 30)).join(", ")}). Use one solid colour.`, "No gradient text.");

  const glow = rules.filter((r) => /box-shadow\s*:[^;]*\b(\d{2,3})px\b[^;]*rgba?\((?!0\s*,\s*0\s*,\s*0)/i.test(r.body) && /(?:\d+(?:px)?\s+){2}(?:[3-9]\d|\d{3})px/.test(r.body) || /text-shadow\s*:[^;]*\b(?:1[2-9]|[2-9]\d)px[^;]*rgba?\((?!0\s*,\s*0\s*,\s*0)/i.test(r.body) || /drop-shadow\(\s*0\s+0\s+\d{2,}px/i.test(r.body));
  add("glow", "No glowing effects", glow.length > 1, `${glow.length} rules add a coloured glow (${glow.slice(0, 2).map((r) => r.sel.slice(0, 30)).join(", ")}). Use a quiet, real shadow or none.`, "No glowing effects.");

  const grads = (css.match(/(?:linear|radial|conic)-gradient\(/g) ?? []).length; const scrim = (css.match(/gradient\([^)]*rgba?\(\s*0\s*,\s*0\s*,\s*0/g) ?? []).length;
  add("gradients", "Gradients are used sparingly", grads - scrim > 6, `${grads - scrim} decorative gradients. Keep gradients for a reason (a picture scrim), not as decoration.`, "Gradients are used sparingly.");

  const floaty = [...css.matchAll(/@keyframes\s+([\w-]*(?:float|bob|levitat|blob|orb|pulse-glow|sparkle|twinkle)[\w-]*)/gi)].map((m) => m[1]);
  const deco = (css.match(/\.[\w-]*(?:blob|orb|sparkle|glow-|floating|particle)[\w-]*/gi) ?? []);
  add("floating", "No floating decorative shapes", floaty.length > 0 || deco.length > 2, `Decorative floating or glowing shapes found (${[...new Set([...floaty, ...deco])].slice(0, 3).join(", ")}). Remove them unless they carry meaning.`, "No floating decoration.");

  const radii = rules.filter((r) => /border-radius\s*:\s*(?:2[4-9]|[3-9]\d|\d{3,})px|border-radius\s*:\s*(?:1\.[5-9]|[2-9](?:\.\d+)?)rem/i.test(r.body) && !/999|50%|9999/.test(r.body));
  add("radius", "Corners are not over-rounded", radii.length > 8, `${radii.length} rules round corners to 24px or more. Pick one radius for the whole site.`, "Corner rounding is restrained.");

  const shadows = rules.filter((r) => /box-shadow\s*:/i.test(r.body)).length;
  add("shadows", "Shadows are not everywhere", shadows > 14, `${shadows} rules have shadows. Use depth only where a layer really sits above another.`, "Shadows are restrained.");

  // the same block repeated in several sections, a pill above every heading, emoji as icons
  const sig = new Map<string, number>(); let pills = 0, emoji = 0, iconCircles = 0;
  for (const f of htmlPages(files)) {
    const doc = parseDocument(f.content);
    walk(doc.children, (e) => {
      if (e.name === "section") { const grid = kids(e).flatMap((k) => (kids(k).length >= 3 ? [k] : [])).find(Boolean); if (grid) { const cs = kids(grid); const s = `${cs[0].name}.${(cs[0].attribs.class ?? "").split(/\s+/)[0]}x${cs.length >= 6 ? "6+" : cs.length}`; if (cs.every((c) => c.name === cs[0].name && (c.attribs.class ?? "").split(/\s+/)[0] === (cs[0].attribs.class ?? "").split(/\s+/)[0])) sig.set(s, (sig.get(s) ?? 0) + 1); } }
      if (/^h[1-3]$/.test(e.name)) { const prev = e.prev && isEl(e.prev as AnyNode) ? (e.prev as Element) : null; if (prev && /(badge|pill|eyebrow|kicker|tag|chip|overline)/i.test(prev.attribs.class ?? "")) pills++; }
      if (/(icon-circle|icon-wrap|icon-box|icon-badge)/i.test(e.attribs.class ?? "")) iconCircles++;
    });
    emoji += (f.content.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").match(EMOJI) ?? []).length;
  }
  const repeated = [...sig].filter(([, n]) => n >= 3);
  add("same-grid", "Sections do not repeat one card grid", repeated.length > 0, `The same grid of identical blocks appears in ${repeated[0]?.[1]} sections. Give each section its own composition (a list, a split, a wide picture, a timeline).`, "Sections vary in composition.");
  add("pills", "No small label above every heading", pills >= 3, `${pills} headings have a small pill or label above them. Keep it only where it says something real.`, "No label-above-heading habit.");
  add("emoji", "No emoji used as icons", emoji >= 3, `${emoji} emoji in the pages. Use one consistent set of drawn icons or none.`, "No emoji icons.");
  add("icon-circles", "Icons are not all in circles", iconCircles >= 3, `${iconCircles} icons sit in coloured circles or boxes, the classic template look. Draw them plainly or remove them.`, "Icons are plain.");
  return out;
}
