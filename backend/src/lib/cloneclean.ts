import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { DraftFile } from "@/db/schema";
import { framerStatic, type StaticReport } from "./framerstatic";

/* A copied demo carries things that belong to the creator's marketing, not to the client's website: "Buy template" bars and "New template!" pop-ups, the
   Framer and Webflow badges, cookie and newsletter pop-ups, chat widgets, and tracking scripts that would report the client's visitors to the creator.
   They are taken out of every page of the copy. Some are added by the platform's own script while the page runs, so a small script (js/clean.js)
   also removes any fixed bar or pop-up whose text offers the template for sale, and a few style rules hide the known badges. */

const isEl = (n: AnyNode): n is Element => n.type === "tag" || n.type === "script" || n.type === "style";
const pos = (n: AnyNode) => n as unknown as { startIndex: number | null; endIndex: number | null };
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const text = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && n.name !== "script" && n.name !== "style" ? n.children.map(text).join(" ") : "");

const BADGE = /(framer-badge|__framer-badge|template-overlay|template-badge|template-promo|template-popup|buy-template|get-template|remix-template|w-webflow-badge|webflow-badge|buy-template|buynow|buy-now|envato-|themeforest-|tf-badge)/i;
const POPUP = /(^|[\s_-])(cookie|cookies|cookie-banner|cookie-consent|consent|gdpr|ccpa|cc-banner|cc-window|onetrust|cookiebot|iubenda|newsletter-popup|exit-intent|promo-popup|welcome-popup|template-popup)([\s_-]|$)/i;
const BUY = /^\s*(buy( this)?( template| theme| now)?|purchase( template| theme)?|get (this )?(template|theme)|remix( this)?( template)?|use (this )?template|buy on (themeforest|envato))\s*[→>»↗]?\s*$/i;
/** "Built by X exclusively for Framer", "Made in Webflow": the template maker's credit line, not the client's. */
const CREDIT = /\b(built|made|designed|created|crafted|template)\b.{0,50}\b(for|with|in|on|by)\s+(framer|webflow)\b|\bmade in (framer|webflow)\b/i;
const SELLING =/(buy template|new template!?|buy now|get this template|purchase template)/i;
const TRACK_SRC = /(googletagmanager|google-analytics|gtag\/js|connect\.facebook\.net|hotjar|clarity\.ms|segment\.(com|io)|mixpanel|plausible\.io|fullstory|intercom|crisp\.chat|tawk\.to|drift\.com|hs-scripts|hubspot|onetrust|cookiebot|usercentrics|cookieyes|termly|iubenda|envato|themeforest|framer\.com\/edit|events\.framer\.com|theme-panel|style-switcher|demo-panel|switcher\.js|purchase-panel)/i;
const TRACK_INLINE = /(gtag\(|dataLayer\s*[=.\[]|fbq\(|_hsq|\bhj\(|clarity\(|Intercom\(|\$crisp|Tawk_API)/;

export const CLEAN_JS = `(function(){var re=/(buy template|new template!?|buy now|get this template|purchase template)/i;
function sweep(){try{document.querySelectorAll("div,a,button,aside,section").forEach(function(el){var cs=getComputedStyle(el);if(cs.position!=="fixed"&&cs.position!=="sticky")return;var t=(el.textContent||"").trim();if(t.length<140&&re.test(t)&&!el.querySelector("nav,main,h1"))el.remove()})}catch(e){}}
new MutationObserver(sweep).observe(document.documentElement,{childList:true,subtree:true});sweep();})();
`;
export const CLEAN_CSS = "/* hides platform badges and template ads that are added while the page runs */\n#__framer-badge-container,.framer-badge,[class*=\"framer-badge\"],.w-webflow-badge,#template-overlay,[class*=\"template-overlay\"],[class*=\"template-badge\"],[class*=\"buy-template\"]{display:none!important}\n";

export type CleanReport = { elements: number; scripts: number; pages: number; framer?: StaticReport };

/** Plain-language notes for the person, when a Framer copy was turned into plain HTML/CSS/JS. */
export function staticNotes(r: CleanReport, keep?: DraftFile[]): string[] {
  const fr = r.framer; if (!fr) return [];
  // only pages the finished site still has (the copy's other pages are removed when the client's pages are chosen)
  if (keep) { const have = new Set(keep.map((f) => f.path)); r = { ...r, framer: { ...fr, lost: fr.lost.filter((l) => have.has(l.split(":")[0])) } }; }
  const n = [`The reference is a Framer site. Framer's own script was removed (it would put the reference's texts back over yours), so the copy is plain HTML, CSS and JS. Entrance animations, scrolling strips and the phone menu now run on a small script of our own.`];
  const lost = r.framer?.lost ?? [];
  if (lost.length) n.push(`Some content only existed inside Framer's script and could not be copied: ${lost.join("; ")}. Add it with Add section, or ask for that part to be rebuilt.`);
  return n;
}

/** Removes the creator's marketing, tracking and pop-ups from every page. Page content is never touched. */
export function cleanClone(files: DraftFile[]): { files: DraftFile[]; report: CleanReport } {
  const report: CleanReport = { elements: 0, scripts: 0, pages: 0 };
  let out = files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path)) return f;
    const html = f.content; const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
    const kill: { start: number; end: number; script: boolean }[] = [];
    const visit = (n: AnyNode) => {
      if (!isEl(n)) return;
      const p = pos(n); const has = p.startIndex != null && p.endIndex != null;
      const id = `${n.attribs?.id ?? ""} ${n.attribs?.class ?? ""} ${(n.attribs?.["data-framer-name"] ?? "").replace(/\s+/g, "-")}`;
      let drop = false, script = false;
      if (n.name === "script") {
        const src = n.attribs.src ?? ""; const code = n.children.map((c) => (c as unknown as { data?: string }).data ?? "").join("");
        if ((src && TRACK_SRC.test(src)) || (!src && TRACK_INLINE.test(code))) { drop = true; script = true; }
      } else if (n.name === "iframe") { if (TRACK_SRC.test(n.attribs.src ?? "")) { drop = true; script = true; } }
      else if (n.name !== "html" && n.name !== "body" && n.name !== "head" && n.name !== "main") {
        if (BADGE.test(id) || POPUP.test(id)) drop = true;
        else if ((n.name === "a" || n.name === "button") && BUY.test(flat(text(n)))) drop = true;
        else if (/position\s*:\s*fixed/i.test(n.attribs?.style ?? "") && flat(text(n)).length < 140 && SELLING.test(text(n))) drop = true;
        else if (CREDIT.test(flat(text(n))) && flat(text(n)).length < 120 && !n.children.some((c) => isEl(c) && CREDIT.test(flat(text(c))))) drop = true;
      }
      if (drop && has) { kill.push({ start: p.startIndex!, end: p.endIndex! + 1, script }); return; }
      n.children.forEach(visit);
    };
    doc.children.forEach(visit);
    if (!kill.length) return f;
    let next = html; for (const k of kill.sort((a, b) => b.start - a.start)) { next = next.slice(0, k.start).replace(/[ \t]*$/, "") + next.slice(k.end).replace(/^[ \t]*\r?\n/, ""); if (k.script) report.scripts++; else report.elements++; }
    report.pages++; return { ...f, content: next };
  });
  // the run-time sweep and the style rules
  const taken = new Set(out.map((f) => f.path)); const jsPath = taken.has("js/clean.js") ? "js/clean-site.js" : "js/clean.js";
  out = out.map((f) => (!f.b64 && /\.html?$/i.test(f.path) && !f.content.includes(jsPath)
    ? { ...f, content: /<\/body>/i.test(f.content) ? f.content.replace(/<\/body>/i, `<script src="${(f.path.match(/\//g) ?? []).map(() => "..").join("/") + ((f.path.includes("/")) ? "/" : "")}${jsPath}"></script>\n</body>`) : f.content } : f));
  out.push({ path: jsPath, content: CLEAN_JS });
  const css = out.find((f) => !f.b64 && /\.css$/i.test(f.path));
  if (css && !css.content.includes("hides platform badges")) out = out.map((f) => (f === css ? { ...f, content: css.content + (css.content.endsWith("\n") ? "" : "\n") + CLEAN_CSS } : f));
  // A Framer copy becomes plain HTML/CSS/JS: Framer's own script would put the reference's texts back over the client's.
  const st = framerStatic(out); if (st.report.pages) { out = st.files; report.framer = st.report; }
  return { files: out, report };
}
