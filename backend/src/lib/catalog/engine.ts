import data from "./data.json";

/* The template engine. A template here is a small RECIPE (category + style + layout choices + colour). The real website files (HTML, CSS, JS)
   are built from the recipe whenever they are needed: for a preview, a draft, or a ZIP download. That is how thousands of templates
   exist without thousands of folders. All visuals are CSS, inline SVG and system fonts, so there are no photos or fonts to license. */

export type Recipe = {
  cat: string; n: number; style: string; palette: number; hero: string; feat: string; panel: string; stats: string; quote: string; cta: string;
  order: number; font: string; radius: string; nav: string; seed: number;
};
type Q = { key: string; label: string; type: "text" | "textarea" | "color" | "list"; default: string; required: boolean; help: string };
type Pack = Record<string, any> & { key: string; name: string; color: string; questions: Q[]; stats: [string, string, string][] };
type StyleDef = { name: string; blurb: string; hero: string; vars: string; css: string };
export const PACKS = data.packs as unknown as Record<string, Pack>;
export const STYLES = data.styles as unknown as Record<string, StyleDef>;
export const STYLE_KEYS = ["aurora", "editorial", "bento", "neo", "minimal", "soft", "gradient", "midnight", "mono", "sunrise"];
export const PALETTES: [string, string][] = [["Ember", "#ea580c"], ["Ocean", "#0284c7"], ["Forest", "#15803d"], ["Violet", "#7c3aed"], ["Rose", "#e11d48"], ["Gold", "#ca8a04"],
  ["Teal", "#0d9488"], ["Indigo", "#4f46e5"], ["Coral", "#f43f5e"], ["Slate", "#475569"], ["Plum", "#a21caf"], ["Lime", "#65a30d"], ["Sky", "#0ea5e9"], ["Terracotta", "#c2410c"],
  ["Navy", "#1e3a8a"], ["Mint", "#10b981"], ["Sand", "#b45309"], ["Berry", "#be185d"], ["Cobalt", "#2563eb"], ["Olive", "#4d7c0f"], ["Magenta", "#c026d3"], ["Copper", "#b45f06"],
  ["Aqua", "#06b6d4"], ["Charcoal", "#27272a"]];

/* ---------------- a small seeded random generator, so a recipe always builds the same website ---------------- */
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)];

/* ---------------- generated SVG art (stands in for photos; unique per recipe) ---------------- */
const P = "var(--p)", P2 = "color-mix(in srgb,var(--p) 55%,#ec4899)", P3 = "color-mix(in srgb,var(--p) 22%,var(--bg))", P4 = "color-mix(in srgb,var(--p) 60%,#fbbf24)", INK = "var(--ink)";
export function art(seed: number, w = 520, h = 440) {
  const r = rng(seed); const kind = Math.floor(r() * 5); let s = "";
  const f = (c: string, o = 1) => `style="fill:${c};opacity:${o}"`;
  if (kind === 0) { s += `<rect width="${w}" height="${h}" rx="28" ${f(P3)}/>`; for (let i = 0; i < 5; i++) s += `<circle cx="${60 + r() * (w - 120)}" cy="${50 + r() * (h - 100)}" r="${40 + r() * 100}" ${f([P, P2, P4][i % 3], .55 + r() * .4)}/>`; s += `<circle cx="${w * .7}" cy="${h * .3}" r="14" ${f(INK, .85)}/>`; }
  else if (kind === 1) { s += `<rect width="${w}" height="${h}" rx="28" ${f(P3)}/>`; const c = 7, rw = 5, g = 12, cw = (w - 60 - g * (c - 1)) / c, ch = (h - 60 - g * (rw - 1)) / rw;
    for (let y = 0; y < rw; y++) for (let x = 0; x < c; x++) { const v = r(); s += `<rect x="${30 + x * (cw + g)}" y="${30 + y * (ch + g)}" width="${cw}" height="${ch}" rx="${r() > .5 ? 6 : ch / 2}" ${v > .72 ? f(P) : v > .5 ? f(P2, .8) : v > .3 ? f(INK, .12) : f("none")} ${v <= .3 ? `style="fill:none;stroke:${INK};opacity:.25;stroke-width:2"` : ""}/>`; } }
  else if (kind === 2) { s += `<rect width="${w}" height="${h}" rx="28" ${f(P3)}/>`; const cols = [P, P2, P4, INK];
    for (let i = 0; i < 4; i++) s += `<g transform="rotate(${-18 + i * 11} ${w / 2} ${h / 2})"><rect x="${70 + i * 26}" y="${60 + i * 20}" width="${w - 190}" height="${h - 200}" rx="22" ${f(cols[i], i === 3 ? .9 : .72)}/></g>`;
    s += `<rect x="130" y="${h - 120}" width="150" height="12" rx="6" ${f("#fff", .85)}/><rect x="130" y="${h - 96}" width="90" height="12" rx="6" ${f("#fff", .6)}/>`; }
  else if (kind === 3) { s += `<rect width="${w}" height="${h}" rx="28" ${f(P3)}/>`; for (let i = 0; i < 6; i++) s += `<circle cx="${w * .5}" cy="${h * 1.02}" r="${70 + i * 52}" style="fill:none;stroke:${[P, P2, P4][i % 3]};stroke-width:${14 + (i % 2) * 8};opacity:${.9 - i * .1}"/>`; s += `<circle cx="${w * .5}" cy="${h * .36}" r="34" ${f(P4)}/>`; }
  else { s += `<rect width="${w}" height="${h}" rx="28" ${f(INK, .95)}/>`; for (let i = 0; i < 28; i++) s += `<rect x="${24 + i * 17}" y="${h - 50 - r() * (h * .65)}" width="11" height="${40 + r() * (h * .6)}" rx="5" ${f(i % 5 === 0 ? P2 : P, .85)}/>`; s += `<path d="M24 ${h * .35} C ${w * .3} ${h * .1}, ${w * .6} ${h * .6}, ${w - 24} ${h * .2}" style="fill:none;stroke:#fff;stroke-width:4;opacity:.8"/>`; }
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Decorative illustration" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
}

/* ---------------- section builders ---------------- */
const btns = (p: Pack) => `<div class="btns"><a class="btn pri" href="contact.html">${p.cta1}</a><a class="btn gho" href="about.html">${p.cta2}</a></div>`;
const loop = (v: string, inner: string) => `{{#each ${v}}}${inner}{{/each}}`;

function hero(rc: Recipe, p: Pack) {
  const st = STYLES[rc.style]; const stats = p.stats; const sub = `{{${p.sub}}}`;
  if (rc.hero === "art-right" || rc.hero === "art-left") {
    const glow = rc.style === "aurora" || rc.style === "midnight" ? '<div class="glow g1"></div><div class="glow g2"></div>' : "";
    return `<section class="hero hx hx-${rc.hero}">${glow}<div class="wrap hxg"><div class="hxt"><span class="eyebrow">${p.eyebrow}</span><h1 style="margin-top:16px">{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}</div><div class="hxa reveal">${art(rc.seed)}</div></div></section>`;
  }
  if (rc.hero === "big") return `<section class="hero hx hx-big">${rc.style === "aurora" ? '<div class="glow g1"></div><div class="glow g2"></div>' : ""}<div class="wrap center"><span class="eyebrow">${p.eyebrow}</span><h1>{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}</div></section>`;
  switch (st.hero) {
    case "center": return `<section class="hero"><div class="wrap center"><span class="pill"><i></i>${p.eyebrow}</span><h1>{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}</div></section>`;
    case "card": return `<section class="hero"><div class="wrap hgrid"><div><span class="eyebrow">${p.eyebrow}</span><h1 style="margin-top:16px">{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}</div><div class="hcard reveal"><small>${p.panel_title}</small><ul>${loop(p.panel, "<li>{{this}}</li>")}</ul><div class="hbadge"><b>{{${stats[0][0]}}}${stats[0][2]}</b><span>${stats[0][1]}</span></div></div></div></section>`;
    case "aurora": return `<section class="hero"><div class="glow g1"></div><div class="glow g2"></div><div class="wrap center"><span class="pill"><i></i>${p.eyebrow}</span><h1>{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}<div class="mock reveal"><div class="bar"><i></i><i></i><i></i></div><div class="row">${loop(p.feat, '<span class="chip">{{this}}</span>')}</div><div class="ln m"></div><div class="ln s"></div></div></div></section>`;
    case "index": return `<section class="hero"><div class="wrap hgrid"><div><span class="eyebrow">${p.eyebrow}</span><h1 style="margin-top:18px">{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}</div><div class="index"><small>${p.feat_eyebrow}</small><ul>${loop(p.feat, "<li>{{this}}</li>")}</ul></div></div></section>`;
    case "tiles": { const t = (i: number, c: string) => `<div class="tile ${c}"><b>{{${stats[i][0]}}}${stats[i][2]}</b><span>${stats[i][1]}</span></div>`;
      return `<section class="hero"><div class="wrap hgrid"><div><span class="eyebrow">${p.eyebrow}</span><h1 style="margin-top:16px">{{tagline}}</h1><p class="sub">${sub}</p>${btns(p)}</div><div class="tiles reveal">${t(0, "t1")}${t(1, "t2")}${t(2, "t3")}<div class="tile t4"><span>${p.eyebrow}</span></div></div></div></section>`; }
    default: return `<section class="hero"><div class="sticker">${p.eyebrow} ★</div><div class="wrap"><h1><mark>{{tagline}}</mark></h1><p class="sub">${sub}</p>${btns(p)}</div></section>`;
  }
}
const marquee = (p: Pack) => { const it = loop(p.feat, "<span>{{this}}</span>"); return `<div class="marquee"><div>${it}${it}${it}${it}</div></div>`; };
function features(rc: Recipe, p: Pack) {
  const head = `<span class="eyebrow">${p.feat_eyebrow}</span><h2>${p.feat_title}</h2><p class="lead">${p.feat_blurb}</p>`;
  if (rc.feat === "zigzag") return `<section><div class="wrap">${head}<div class="zz">${loop(p.feat, `<div class="zzi reveal"><div class="zza">${art(rc.seed + 7, 480, 300)}</div><div class="zzt"><h3>{{this}}</h3><a class="go" href="contact.html">Enquire →</a></div></div>`)}</div></div></section>`;
  return `<section><div class="wrap">${head}<div class="grid3">${loop(p.feat, '<div class="fcard reveal"><h3>{{this}}</h3></div>')}</div></div></section>`;
}
const panel = (p: Pack) => `<section class="alt panel-sec"><div class="wrap split"><div class="reveal"><span class="eyebrow">${p.panel_eyebrow}</span><h2>${p.panel_title}</h2><p class="lead">${p.panel_text}</p></div><div class="panel reveal"><ul>${loop(p.panel, "<li>{{this}}</li>")}</ul></div></div></section>`;
const statsSec = (p: Pack) => `<section class="stats-sec"><div class="wrap stats">${p.stats.map(([v, l, s]) => `<div class="stat reveal"><b>{{${v}}}${s}</b><span>${l}</span></div>`).join("")}</div></section>`;
const quote = (p: Pack) => `<section class="alt quote-sec"><div class="wrap"><p class="quote reveal">“{{${p.quote}}}”</p><p class="qby">— {{${p.quote_by}}}</p></div></section>`;
const cta = (p: Pack) => `<section class="ctaband"><div class="wrap"><div class="ct"><h2>${p.cta_title}</h2><p class="lead" style="margin:0 auto;color:inherit;opacity:.85">${p.cta_text}</p></div><div class="btns" style="justify-content:center"><a class="btn pri" href="contact.html">${p.cta1}</a></div></div></section>`;

const ORDERS = [["hero", "marquee", "features", "panel", "stats", "quote", "cta"], ["hero", "stats", "features", "panel", "quote", "cta"],
  ["hero", "marquee", "panel", "features", "quote", "stats", "cta"], ["hero", "features", "quote", "panel", "stats", "cta"]];

function shell(rc: Recipe, p: Pack, title: string, body: string) {
  const links = [["index.html", "Home"], ["about.html", "About"], ["services.html", p.nav_feat]].map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join("") + `<li><a class="cta" href="contact.html">${p.nav_cta}</a></li>`;
  const cls = `f-${rc.feat} p-${rc.panel} s-${rc.stats} q-${rc.quote} c-${rc.cta} n-${rc.nav} r-${rc.radius} ff-${rc.font} st-${rc.style}`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — {{site_name}}</title><meta name="description" content="{{tagline}}"><meta property="og:title" content="{{site_name}}"><meta property="og:description" content="{{tagline}}">
<link rel="stylesheet" href="css/style.css"></head><body class="${cls}">
<header><div class="wrap"><nav><a class="brand" href="index.html">{{site_name}}</a><ul>${links}</ul><button class="menu" aria-label="Menu">☰</button></nav></div></header>
${body}
<footer><div class="wrap"><div class="fg"><div><b>{{site_name}}</b><p>{{tagline}}</p></div><div><b>Explore</b><p><a href="about.html">About</a><br><a href="services.html">${p.nav_feat}</a><br><a href="contact.html">Contact</a></p></div><div><b>Contact</b><p>{{address}}<br>{{phone}}<br>{{email}}</p></div></div>
<div class="copy">© {{year}} {{site_name}}. All rights reserved.</div></div></footer>
<script src="js/main.js"></script></body></html>`;
}

const VARIANT_CSS = `
/* layout variants (shared by every style) */
.hx .hxg{display:grid;grid-template-columns:1.05fr .95fr;gap:56px;align-items:center}.hx-art-left .hxg{grid-template-columns:.95fr 1.05fr}.hx-art-left .hxt{order:2}
.hx .hxt .sub,.hx .hxt h1{margin-left:0!important;margin-right:0!important}.hx .hxa svg{width:100%;height:auto;display:block;filter:drop-shadow(0 30px 40px rgba(0,0,0,.18))}.hx .hxg{position:relative}
.hx-big{padding:140px 0 110px!important}.hx-big .wrap{text-align:center;position:relative}.hx-big h1{font-size:clamp(3rem,9vw,7.4rem);max-width:1000px;margin:12px auto 0!important;line-height:.95}.hx-big .sub{margin:28px auto 0!important;max-width:640px}.hx-big .btns{justify-content:center}
body:not(.f-list) .fcard:before{content:""!important;display:block;width:42px;height:42px;margin-bottom:26px!important;background:color-mix(in srgb,var(--p) 24%,transparent)!important;border-radius:12px;font-size:0}
body:not(.f-list) .fcard:nth-child(3n+2):before{border-radius:50%}body:not(.f-list) .fcard:nth-child(3n):before{border-radius:4px 22px 4px 22px}
.f-list .grid3{display:block!important;border-top:1px solid var(--line);margin-top:44px}
.f-list .fcard{display:flex!important;align-items:baseline;gap:22px;padding:24px 6px!important;border:0!important;border-bottom:1px solid var(--line)!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;transform:none!important;grid-column:auto!important;color:inherit!important}
.f-list .fcard:before{content:counter(n,decimal-leading-zero)!important;width:auto!important;height:auto!important;background:none!important;color:var(--p)!important;margin:0!important;font-weight:700;font-size:.9rem;border-radius:0!important}
.f-list .fcard h3{font-size:clamp(1.3rem,3vw,2rem);flex:1}.f-list .fcard:after{content:"→";color:var(--p);transition:.3s}.f-list .fcard:hover:after{transform:translateX(6px)}.f-list .fcard:hover{padding-left:20px!important}
.f-cols2 .grid3{grid-template-columns:repeat(2,minmax(0,1fr))!important}.f-cols2 .fcard{padding:44px 34px!important;min-height:170px;grid-column:auto!important}.f-cols2 .fcard h3{font-size:1.6rem}
.f-bento .grid3{grid-template-columns:repeat(4,minmax(0,1fr))!important;grid-auto-rows:150px}.f-bento .fcard{grid-column:span 1!important;display:flex;flex-direction:column;justify-content:space-between}
.f-bento .fcard:nth-child(6n+1){grid-column:span 2!important;grid-row:span 2}.f-bento .fcard:nth-child(6n+4){grid-column:span 2!important}
.zz{margin-top:46px;display:grid;gap:40px}.zzi{display:grid;grid-template-columns:1fr 1.1fr;gap:44px;align-items:center}.zzi:nth-child(even) .zza{order:2}.zza svg{width:100%;height:auto;max-height:260px;display:block}
.zzt h3{font-size:clamp(1.5rem,3.4vw,2.4rem);margin-bottom:10px}.zzt .go{color:var(--p);font-weight:700}.zzi:nth-child(3n+2) .zza svg{filter:hue-rotate(40deg)}.zzi:nth-child(3n) .zza svg{filter:hue-rotate(-40deg)}
.p-stack .panel-sec .split{grid-template-columns:1fr!important;text-align:center}.p-stack .panel{max-width:780px;margin:0 auto;width:100%}.p-stack .panel ul{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}.p-stack .panel li{border:1px solid var(--line)!important;border-radius:999px;padding:10px 18px!important}
.p-timeline .panel{background:transparent!important;border:0!important;box-shadow:none!important;padding:0 0 0 34px!important;border-left:2px solid var(--p)!important;border-radius:0!important}.p-timeline .panel li{position:relative;border:0!important;padding:15px 0!important}
.p-timeline .panel li:before{content:"";position:absolute;left:-43px;top:22px;width:14px;height:14px;border-radius:50%;background:var(--p);box-shadow:0 0 0 5px var(--bg)}
.s-cards .stat{padding:36px 20px;border:1px solid var(--line);border-radius:18px;background:color-mix(in srgb,var(--ink) 4%,transparent)}
.s-band .stats-sec{background:var(--p);color:#fff}.s-band .stat b,.s-band .stat span{color:#fff!important}
.q-card .quote{background:color-mix(in srgb,var(--p) 10%,transparent);padding:52px;border-radius:28px}
.q-split .quote-sec .wrap{display:grid;grid-template-columns:auto 1fr;gap:6px 34px;align-items:center;max-width:980px}.q-split .quote-sec .wrap:before{content:"“";grid-row:span 2;font-size:9rem;line-height:.6;color:var(--p);font-family:Georgia,serif}
.q-split .quote,.q-split .qby{text-align:left;margin:0}.q-split .qby{grid-column:2}
.c-split .ctaband .wrap{display:flex;align-items:center;justify-content:space-between;gap:30px;text-align:left}.c-split .ctaband h2{margin:0 0 8px!important;max-width:620px}.c-split .ctaband .lead{margin:0!important}.c-split .ctaband .btns{margin:0!important}
.c-min .ctaband{background:transparent!important;color:var(--ink)!important;border-block:1px solid var(--line)!important;margin:0!important;border-radius:0!important;box-shadow:none!important}.c-min .ctaband .btn.pri{background:var(--p)!important;color:#fff!important;border-color:var(--p)!important}
.n-center nav{flex-direction:column;height:auto!important;padding:16px 0;gap:10px}.n-center nav ul{gap:26px}
.r-0 :is(.fcard,.panel,.btn,.hcard,.tile,.mock,.stat,.quote,.ctaband){border-radius:0!important}.r-6 :is(.fcard,.panel,.btn,.hcard,.tile,.mock,.stat,.quote,.ctaband){border-radius:6px!important}
.r-14 :is(.fcard,.panel,.btn,.hcard,.tile,.mock,.stat,.quote,.ctaband){border-radius:14px!important}.r-24 :is(.fcard,.panel,.btn,.hcard,.tile,.mock,.stat,.quote,.ctaband){border-radius:24px!important}.r-36 :is(.fcard,.panel,.btn,.hcard,.tile,.mock,.stat,.quote,.ctaband){border-radius:36px!important}
.ff-serif{--head:ui-serif,Georgia,'Times New Roman',serif}.ff-round{--head:ui-rounded,'Nunito','Trebuchet MS',system-ui,sans-serif}.ff-display{--head:'Arial Black',Impact,system-ui,sans-serif}.ff-mono{--head:ui-monospace,'SF Mono',Menlo,Consolas,monospace}
@media(max-width:860px){.hx .hxg,.zzi{grid-template-columns:1fr!important}.hx-art-left .hxt{order:0}.zzi:nth-child(even) .zza{order:0}.f-bento .grid3{grid-template-columns:1fr 1fr!important;grid-auto-rows:auto}.f-bento .fcard:nth-child(n){grid-column:auto!important;grid-row:auto!important}
 .f-cols2 .grid3{grid-template-columns:1fr!important}.n-center nav{flex-direction:row;height:76px!important;padding:0}.c-split .ctaband .wrap{flex-direction:column;text-align:center}.q-split .quote-sec .wrap{grid-template-columns:1fr}.q-split .quote-sec .wrap:before{display:none}.q-split .qby{grid-column:1}}
`;

/* ---------------- building a recipe ---------------- */
export const recipeQuestions = (rc: Recipe): Q[] => [...PACKS[rc.cat].questions, { key: "primary_color", label: "Main colour", type: "color", default: PALETTES[rc.palette][1], required: false, help: "" }];

export function recipeFiles(rc: Recipe): { path: string; content: string }[] {
  const p = PACKS[rc.cat], st = STYLES[rc.style]; const pg = (title: string, body: string) => shell(rc, p, title, body);
  const parts: Record<string, string> = { hero: hero(rc, p), marquee: marquee(p), features: features(rc, p), panel: panel(p), stats: statsSec(p), quote: quote(p), cta: cta(p) };
  const header = (t: string) => `<section><div class="wrap"><span class="eyebrow">${t}</span></div></section>`;
  void header;
  const about = `<section><div class="wrap split"><div class="reveal"><span class="eyebrow">About us</span><h2>${p.about_title}</h2><p class="lead">{{${p.about}}}</p></div><div class="panel reveal"><ul>${loop(p.panel, "<li>{{this}}</li>")}</ul></div></div></section>`;
  const contact = `<section><div class="wrap split"><div class="reveal"><span class="eyebrow">Contact</span><h2>${p.contact_title}</h2><p class="lead">{{address}}</p><p style="margin-top:18px"><b>Phone</b> {{phone}}<br><b>Email</b> <a href="mailto:{{email}}" style="text-decoration:underline">{{email}}</a></p></div><div class="panel reveal"><ul>${loop(p.panel, "<li>{{this}}</li>")}</ul></div></div></section>`;
  return [
    { path: "index.html", content: pg("Home", ORDERS[rc.order].map((k) => parts[k]).join("")) },
    { path: "about.html", content: pg("About", about + parts.stats + parts.quote + parts.cta) },
    { path: "services.html", content: pg(p.nav_feat, parts.features + parts.cta) },
    { path: "contact.html", content: pg("Contact", contact) },
    { path: "css/style.css", content: st.vars + "\n" + (data.baseCss as string) + st.css + VARIANT_CSS },
    { path: "js/main.js", content: data.js as string },
  ];
}

/* ---------------- the catalog: 52 recipes for every category ---------------- */
export const PER_CATEGORY = 52;
export function buildRecipes(): Recipe[] {
  const cats = Object.keys(PACKS).sort(); const out: Recipe[] = [];
  for (let i = 0; i < PER_CATEGORY; i++) cats.forEach((cat, ci) => {   // round-robin: neighbours in the list belong to different categories
    const r = rng(ci * 7919 + i * 104729 + 17); const style = STYLE_KEYS[i % STYLE_KEYS.length]; const plain = style === "neo" || style === "mono";
    out.push({ cat, n: i + 1, style, palette: (i * 5 + ci * 7) % PALETTES.length,
      hero: pick(r, ["style", "style", "art-right", "art-left", "big"]), feat: pick(r, ["grid", "list", "cols2", "zigzag", "bento"]), panel: pick(r, ["split", "split", "stack", "timeline"]),
      stats: pick(r, ["row", "cards", "band"]), quote: pick(r, ["center", "card", "split"]), cta: pick(r, ["band", "split", "min"]), order: Math.floor(r() * ORDERS.length),
      font: plain ? "style" : pick(r, ["style", "style", "serif", "round", "display", "mono"]), radius: plain ? "style" : pick(r, ["style", "style", "0", "6", "14", "24", "36"]),
      nav: pick(r, ["std", "std", "center"]), seed: Math.floor(r() * 1e6) });
  });
  return out;
}
export const recipeSlug = (rc: Recipe) => `${rc.cat}-${String(rc.n).padStart(2, "0")}-${rc.style}`;
export const recipeName = (rc: Recipe) => `${PACKS[rc.cat].name} · ${PALETTES[rc.palette][0]} ${STYLES[rc.style].name}`;
/** Display-only price: richer layouts cost more. Nothing is charged anywhere. */
export const recipePrice = (rc: Recipe) => { const s = +(rc.hero !== "style") + +(rc.feat === "zigzag" || rc.feat === "bento") + +(rc.panel !== "split") + +(rc.order !== 0); return [0, 0, 999, 1499, 1999][s]; };
export const recipeTags = (rc: Recipe) => [STYLES[rc.style].name, `${rc.feat} features`, rc.hero === "style" ? "classic hero" : rc.hero === "big" ? "big-type hero" : "illustrated hero", rc.order % 2 ? "stats first" : "story first", rc.nav === "center" ? "centered nav" : "standard nav"];
