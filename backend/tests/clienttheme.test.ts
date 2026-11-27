import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { themeCheck, themeFromHtml, themeRules, type ClientTheme } from "../src/lib/clienttheme";
import { indexDraftFromHtml, isProductIndex, parseProductIndex } from "../src/lib/productindex";
import { buildClaudePrompt } from "../src/lib/claudeprompt";
import { briefSchema } from "../src/lib/aibrief";
import type { Ref } from "../src/lib/framerrefs";

const page = readFileSync("bench/cases/datavicloud-home.html", "utf8");

test("the theme is read from the client's own homepage: palette by role and motion; its type and shape are offered, not applied", () => {
  const t = themeFromHtml(page);
  assert.deepEqual(t.colours, { primary: "#615df5", secondary: "#191684", highlight: "#a8a5ff", background: "#ffffff", surface: "#f6f5ff", "dark band": "#0d0c1d", text: "#0d0c1d", muted: "#55536e", border: "#e4e2f5" });
  assert.equal(t.headingFont, "", "the reference keeps its fonts (Trebuchet MS replaced Accrue's type and the look was lost)");
  assert.equal(t.radius, "");
  assert.match(t.pageType ?? "", /font Trebuchet MS, corners 14px/);
  assert.deepEqual(t.motion.use, ["hover lift", "smooth scroll"]);
  assert.equal(t.motion.overall, "calm");
});

test("the homepage becomes a product index draft: theme, identity, FAQ, every section's words, and the page's own review notes", () => {
  const { text, notes } = indexDraftFromHtml(page, "datavicloud-home.html");
  assert.ok(isProductIndex(text));
  const r = parseProductIndex(text);
  assert.equal(r.index.name, "DataviCloud");
  assert.equal(r.index.faq.length, 6);
  assert.equal(r.index.theme.colours.primary, "#615df5");
  for (const s of ["### The problem — Growth slows when pipeline runs thin.", "**Find who is in real pain**", "Super hot", "**With DataviCloud**"]) assert.ok(text.includes(s), s);
  assert.equal(notes.length, 3);
  assert.ok(notes.some((n) => /placeholder/.test(n)), "the placeholder quotes are flagged");
  assert.equal((text.match(/Check your pipeline coverage/g) ?? []).length, 1, "a button's words are not repeated by its wrapper");
});

const theme: ClientTheme = { colours: { primary: "#615df5", secondary: "#191684", background: "#ffffff", "dark band": "#0d0c1d" }, gradient: "", headingFont: "Trebuchet MS", bodyFont: "", headingWeight: "", radius: "14px", shadows: "",
  motion: { overall: "calm", speed: "normal", use: ["marquee strip", "hover lift"], never: ["floating cards"], only: false } };
const site = (css: string, html = "") => [{ path: "index.html", content: `<html><body>${html}</body></html>` }, { path: "css/style.css", content: css }, { path: "css/kit.css", content: ".a{color:var(--accent,#2563eb)}" }];
const good = ":root{--accent:#615df5;--accent-2:#191684;--bg:#ffffff;--bg-dark:#0d0c1d}body{font-family:'Trebuchet MS',sans-serif}.b{background:#615df5}.c{color:#615df5}.d:hover{transform:translateY(-2px)}";

test("the theme check passes a site that follows the theme", () => {
  const r = themeCheck(site(good, '<div data-marquee><div class="marquee-track"><span>a</span></div></div>') as never, theme);
  assert.deepEqual(r.filter((c) => c.status !== "ok").map((c) => c.id), []);
});

test("the theme check catches a missing colour, a foreign hue, a missing effect and a forbidden one", () => {
  const bad = ":root{--accent:#615df5}.x{color:#8241ff}.y{background:#8241ff}.z{border-color:#8241ff}.w{color:#8241ff}@keyframes bob{50%{transform:translateY(-8px)}}.f{animation:bob 6s infinite}";
  const r = Object.fromEntries(themeCheck(site(bad) as never, theme).map((c) => [c.id, c]));
  assert.equal(r["theme-palette"].status, "warn");
  assert.match(r["theme-palette"].detail, /secondary #191684/);
  assert.equal(r["theme-primary"].status, "fail", "the reference's violet #8241ff took over");
  assert.equal(r["theme-foreign"].status, "warn");
  assert.equal(r["theme-use-marquee-strip"].status, "fail");
  assert.equal(r["theme-never-floating-cards"].status, "fail");
});

test("the build prompt carries the theme as orders that win over the reference", () => {
  const { text } = indexDraftFromHtml(page, "datavicloud-home.html");
  const brief = briefSchema.parse({ name: "DataviCloud", kind: "B2B pipeline platform", about: "DataviCloud builds qualified pipeline for lean B2B teams.", pages: ["Home"], color: "#615df5" });
  const p = buildClaudePrompt({ ref: { name: "Accrue", url: "https://accrue.framer.ai/", preview: "https://accrue.framer.ai/" } as unknown as Ref, brief, existing: text, hasLogo: false, ownImages: [] });
  assert.match(p, /THE CLIENT'S THEME \(from their product index; it WINS over the reference/);
  assert.match(p, /--accent: #615df5; --accent-2: #191684; --accent-light: #a8a5ff/);
  assert.match(p, /Type: the REFERENCE's own fonts/);
  assert.match(p, /Corners and buttons: the REFERENCE's own radius/);
  assert.match(p, /tint it with the theme colours/);
  assert.match(text, /Your page uses font Trebuchet MS, corners 14px, soft shadows; write them below to use them instead/);
  assert.match(p, /hover lift: cards and buttons move up/);
  assert.match(p, /Use every effect the client's theme \(STEP 2\) lists/);
  assert.doesNotMatch(p, /Type: headings Inter/, "the default type is not given beside the client theme");
  assert.doesNotMatch(p, /no purple-blue gradients/, "the client's own violet glow is not called an AI look");
  assert.match(themeRules({ ...theme, motion: { ...theme.motion, only: true } }), /Use ONLY these effects/);
});
