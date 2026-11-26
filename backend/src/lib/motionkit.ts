import type { DraftFile } from "@/db/schema";

/* The motion kit: our own small, dependency-free, tested building blocks for pages that move the way the best SaaS and product sites do. A scroll-linked step list with
   a sticky menu, tabs that switch product screens, filter chips that filter, counters and progress bars that run when seen, a marquee, reveals, parallax, a header that
   reacts to scrolling. Each module is driven by data attributes in the page's plain HTML, so the words stay editable text. Nothing is loaded from outside, nothing uses eval,
   the page is complete without JavaScript (the script adds the "js" class only after it started), and everything respects reduced motion. The plan picks the modules the
   design truly uses; only those are written into js/kit.js and css/kit.css. The UI building blocks (windows, phones, chips, bars) are plain CSS classes that use the site's
   own colour variables (--bg, --ink, --muted, --line, --accent, --on-accent, --radius). */

export type KitModule = { id: string; use: string; doc: string; js: string; css: string };

const BASE_JS = String.raw`var d=document,rm=matchMedia('(prefers-reduced-motion: reduce)').matches,io=function(fn,o){return 'IntersectionObserver' in window?new IntersectionObserver(fn,o):null;},each=function(sel,fn,root){[].slice.call((root||d).querySelectorAll(sel)).forEach(fn);};`;

export const KIT: KitModule[] = [
  { id: "reveal", use: "elements that rise, fade or slide in once as they scroll into view",
    doc: `data-reveal="rise|fade|left|right|scale" on any element, optional data-delay="120" (ms) for a stagger. Vary the kinds; do not put the same one on everything.`,
    js: String.raw`function reveal(){var els=[].slice.call(d.querySelectorAll('[data-reveal]'));if(!els.length)return;var o=io(function(es){es.forEach(function(e){if(e.isIntersecting){var t=e.target,dl=t.getAttribute('data-delay');if(dl)t.style.transitionDelay=dl+'ms';t.classList.add('is-in');o.unobserve(t);}});},{threshold:.15,rootMargin:'0px 0px -6% 0px'});if(!o||rm){els.forEach(function(e){e.classList.add('is-in');});return;}els.forEach(function(e){o.observe(e);});}`,
    css: String.raw`.js [data-reveal]{opacity:0;transition:opacity .7s cubic-bezier(.22,1,.36,1),transform .7s cubic-bezier(.22,1,.36,1)}
.js [data-reveal=rise]{transform:translateY(24px)}.js [data-reveal=left]{transform:translateX(-28px)}.js [data-reveal=right]{transform:translateX(28px)}.js [data-reveal=scale]{transform:scale(.96)}
.js [data-reveal].is-in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.js [data-reveal]{opacity:1;transform:none;transition:none}}` },
  { id: "stepper", use: "a sticky list of steps beside panels that scroll; the active step follows the scroll (the Saasbright 'Collect requests, Plan the roadmap, Track the work' pattern)",
    doc: `<section class="ui-stepper" data-stepper><ol class="ui-stepper-nav" data-stepper-nav><li><a href="#step-1" data-step="1">Step name</a></li>...</ol><div class="ui-stepper-panels"><article id="step-1" data-step-panel="1">heading, text and a product screen (.ui-window)</article>...</div></section>. The script marks the active step and panel (.is-active, data-active on the section, --step-progress 0 to 1).`,
    js: String.raw`function stepper(){each('[data-stepper]',function(root){var links=[].slice.call(root.querySelectorAll('[data-step]')),panels=[].slice.call(root.querySelectorAll('[data-step-panel]'));if(!links.length||!panels.length)return;function set(n){root.setAttribute('data-active',n);links.forEach(function(l){var on=l.getAttribute('data-step')===String(n);if(l.parentNode)l.parentNode.classList.toggle('is-active',on);if(on)l.setAttribute('aria-current','step');else l.removeAttribute('aria-current');});panels.forEach(function(p){p.classList.toggle('is-active',p.getAttribute('data-step-panel')===String(n));});root.style.setProperty('--step-progress',((n-1)/Math.max(1,panels.length-1)).toFixed(3));}set(1);var o=io(function(es){es.forEach(function(e){if(e.isIntersecting)set(Number(e.target.getAttribute('data-step-panel')));});},{rootMargin:'-45% 0px -45% 0px'});if(o)panels.forEach(function(p){o.observe(p);});links.forEach(function(l){l.addEventListener('click',function(ev){var t=root.querySelector('[data-step-panel="'+l.getAttribute('data-step')+'"]');if(t){ev.preventDefault();t.scrollIntoView({behavior:rm?'auto':'smooth',block:'center'});}});});});}`,
    css: String.raw`.ui-stepper{display:grid;grid-template-columns:minmax(180px,.34fr) 1fr;gap:clamp(24px,5vw,64px);align-items:start}
.ui-stepper-nav{position:sticky;top:96px;list-style:none;margin:0;padding:0;display:grid;gap:4px}
.ui-stepper-nav li{border-left:2px solid var(--line,#ddd);padding-left:16px}
.ui-stepper-nav a{display:block;padding:8px 0;color:var(--muted,#777);text-decoration:none;font-size:1.25rem;transition:color .25s}
.ui-stepper-nav li.is-active{border-left-color:var(--accent,#2563eb)}.ui-stepper-nav li.is-active a{color:var(--ink,#111)}
.ui-stepper-panels>[data-step-panel]{min-height:70vh;padding-block:24px}
.js .ui-stepper-panels>[data-step-panel]{opacity:.35;transition:opacity .4s}.js .ui-stepper-panels>[data-step-panel].is-active{opacity:1}
@media (max-width:820px){.ui-stepper{grid-template-columns:1fr}.ui-stepper-nav{position:static;display:flex;flex-wrap:wrap;gap:8px 20px}.ui-stepper-nav li{border-left:0;padding-left:0}.ui-stepper-nav a{font-size:1rem}.ui-stepper-panels>[data-step-panel]{min-height:0}}
@media (prefers-reduced-motion:reduce){.js .ui-stepper-panels>[data-step-panel]{opacity:1;transition:none}}` },
  { id: "tabs", use: "tabs that switch between product screens (Timeline, Board, List, Updates)",
    doc: `<div data-tabs><div role="tablist"><button role="tab" id="t1" aria-controls="p1" aria-selected="true">Timeline</button><button role="tab" id="t2" aria-controls="p2" aria-selected="false">Board</button></div><div role="tabpanel" id="p1" aria-labelledby="t1">...</div><div role="tabpanel" id="p2" aria-labelledby="t2">...</div></div>. Arrow keys, Home and End work. Without JavaScript every panel shows.`,
    js: String.raw`function tabs(){each('[data-tabs]',function(root){var btns=[].slice.call(root.querySelectorAll('[role="tab"]')),panels=[].slice.call(root.querySelectorAll('[role="tabpanel"]'));if(!btns.length)return;function show(i,focus){btns.forEach(function(b,k){b.setAttribute('aria-selected',k===i?'true':'false');b.tabIndex=k===i?0:-1;});panels.forEach(function(p,k){p.hidden=k!==i;});if(focus)btns[i].focus();}var start=0;btns.forEach(function(b,k){if(b.getAttribute('aria-selected')==='true')start=k;});show(start);btns.forEach(function(b,i){b.addEventListener('click',function(){show(i);});b.addEventListener('keydown',function(e){var n=null;if(e.key==='ArrowRight')n=(i+1)%btns.length;else if(e.key==='ArrowLeft')n=(i-1+btns.length)%btns.length;else if(e.key==='Home')n=0;else if(e.key==='End')n=btns.length-1;if(n!==null){e.preventDefault();show(n,true);}});});});}`,
    css: String.raw`[role=tablist]{display:flex;gap:4px;border-bottom:1px solid var(--line,#ddd);flex-wrap:wrap}
[role=tab]{appearance:none;background:none;border:0;border-bottom:2px solid transparent;padding:10px 14px;font:inherit;color:var(--muted,#777);cursor:pointer;margin-bottom:-1px}
[role=tab][aria-selected=true]{color:var(--ink,#111);border-bottom-color:var(--accent,#2563eb)}
[role=tab]:focus-visible{outline:2px solid var(--accent,#2563eb);outline-offset:2px}` },
  { id: "filter", use: "chips that really filter a list of rows (All, Customers, Team)",
    doc: `<div data-filter-group="requests"><button data-filter="all" aria-pressed="true">All 48</button><button data-filter="customers" aria-pressed="false">Customers 31</button></div> and rows <li data-filter-item="requests" data-tags="customers">...</li>. A row with several tags: data-tags="customers team".`,
    js: String.raw`function filter(){each('[data-filter-group]',function(root){var scope=root.getAttribute('data-filter-group'),chips=[].slice.call(root.querySelectorAll('[data-filter]')),rows=[].slice.call(d.querySelectorAll('[data-filter-item="'+scope+'"]'));chips.forEach(function(c){c.addEventListener('click',function(){var f=c.getAttribute('data-filter');chips.forEach(function(x){x.setAttribute('aria-pressed',x===c?'true':'false');});rows.forEach(function(r){var tags=(r.getAttribute('data-tags')||'').split(/\s+/);r.hidden=!(f==='all'||tags.indexOf(f)>-1);});});});});}`,
    css: String.raw`[data-filter-group]{display:flex;gap:6px;flex-wrap:wrap}
[data-filter]{appearance:none;border:1px solid var(--line,#ddd);background:var(--bg,#fff);color:var(--ink,#111);border-radius:999px;padding:4px 12px;font:inherit;font-size:.85rem;cursor:pointer}
[data-filter][aria-pressed=true]{background:var(--ink,#111);color:var(--bg,#fff);border-color:var(--ink,#111)}
[data-filter]:focus-visible{outline:2px solid var(--accent,#2563eb);outline-offset:2px}` },
  { id: "counters", use: "numbers that count up once when seen (only for numbers the client really gave)",
    doc: `<span data-count>128</span> (the final number is the element's own text; prefix and suffix such as $ or % are kept).`,
    js: String.raw`function counters(){var els=[].slice.call(d.querySelectorAll('[data-count]'));if(!els.length||rm)return;function run(el){var raw=el.textContent,m=raw.match(/[0-9][0-9,.]*/);if(!m)return;var num=parseFloat(m[0].replace(/,/g,'')),dec=(m[0].split('.')[1]||'').length,pre=raw.slice(0,m.index),post=raw.slice(m.index+m[0].length),t0=null;function f(t){if(t0===null)t0=t;var p=Math.min(1,(t-t0)/1200),v=num*(1-Math.pow(1-p,3));el.textContent=pre+(dec?v.toFixed(dec):Math.round(v).toLocaleString('en-US'))+post;if(p<1)requestAnimationFrame(f);else el.textContent=raw;}requestAnimationFrame(f);}var o=io(function(es){es.forEach(function(e){if(e.isIntersecting){run(e.target);o.unobserve(e.target);}});},{threshold:.6});if(o)els.forEach(function(e){o.observe(e);});}`,
    css: String.raw`[data-count]{font-variant-numeric:tabular-nums}` },
  { id: "bars", use: "progress and timeline bars that fill once when seen",
    doc: `<div class="ui-bar"><span class="ui-bar-fill" style="--w:68%" data-bar="68"></span></div> (the inline --w is the final width, so it also shows without JavaScript).`,
    js: String.raw`function bars(){var els=[].slice.call(d.querySelectorAll('[data-bar]'));if(!els.length||rm)return;var o=io(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.style.setProperty('--w',e.target.getAttribute('data-bar')+'%');o.unobserve(e.target);}});},{threshold:.4});if(!o)return;els.forEach(function(e){e.style.setProperty('--w','0%');o.observe(e);});}`,
    css: String.raw`.ui-bar{height:26px;background:var(--line,#e5e7eb);border-radius:var(--radius,6px);overflow:hidden}
.ui-bar-fill{display:block;height:100%;width:var(--w,100%);background:var(--accent,#2563eb);color:var(--on-accent,#fff);font-size:.8rem;padding:0 10px;display:flex;align-items:center;transition:width 1.1s cubic-bezier(.22,1,.36,1)}` },
  { id: "marquee", use: "a slow scrolling strip of short items (languages, integrations, customers the client names)",
    doc: `<div data-marquee><div class="marquee-track"><span>English</span><span>Tamil</span>...</div></div>. The script repeats the items once so the loop is seamless; it pauses on hover and stands still for reduced motion.`,
    js: String.raw`function marquee(){each('[data-marquee]',function(root){var t=root.querySelector('.marquee-track');if(!t||rm||t.getAttribute('data-ready'))return;var c=t.cloneNode(true);c.setAttribute('aria-hidden','true');c.setAttribute('data-ready','1');t.setAttribute('data-ready','1');t.parentNode.appendChild(c);root.classList.add('is-running');});}`,
    css: String.raw`[data-marquee]{display:flex;overflow:hidden;gap:0}
.marquee-track{display:flex;flex:none;gap:40px;padding-right:40px;min-width:100%;justify-content:space-around}
[data-marquee].is-running .marquee-track{animation:kit-marquee 32s linear infinite}
[data-marquee]:hover .marquee-track{animation-play-state:paused}
@keyframes kit-marquee{to{transform:translateX(-100%)}}
@media (prefers-reduced-motion:reduce){[data-marquee]{overflow-x:auto}[data-marquee] .marquee-track{animation:none}}` },
  { id: "parallax", use: "a picture or layer that moves slower than the page (hero picture only; never text)",
    doc: `data-parallax="0.15" on a picture wrapper (0.1 to 0.25). Off on phones and for reduced motion.`,
    js: String.raw`function parallax(){var els=[].slice.call(d.querySelectorAll('[data-parallax]'));if(!els.length||rm)return;var busy=false;function upd(){busy=false;if(innerWidth<768){els.forEach(function(e){e.style.transform='';});return;}els.forEach(function(e){var r=e.getBoundingClientRect(),f=parseFloat(e.getAttribute('data-parallax'))||.15;e.style.transform='translate3d(0,'+((r.top+r.height/2-innerHeight/2)*-f).toFixed(1)+'px,0)';});}addEventListener('scroll',function(){if(!busy){busy=true;requestAnimationFrame(upd);}},{passive:true});upd();}`,
    css: String.raw`[data-parallax]{will-change:transform}` },
  { id: "header", use: "a header that changes once the page is scrolled (shadow or background)",
    doc: `data-header on the <header>; the script adds .is-scrolled after 8px of scrolling. Style .is-scrolled yourself.`,
    js: String.raw`function header(){var h=d.querySelector('[data-header]');if(!h)return;function f(){h.classList.toggle('is-scrolled',scrollY>8);}addEventListener('scroll',f,{passive:true});f();}`,
    css: "" },
];

/** The UI building blocks for product mockups: always written when any module is used, because the modules animate these. Plain CSS, the site's own variables. */
const UI_CSS = String.raw`.ui-window{background:var(--bg,#fff);border:1px solid var(--line,#e5e7eb);border-radius:calc(var(--radius,8px) + 4px);overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,.08)}
.ui-window-bar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid var(--line,#e5e7eb);color:var(--muted,#777);font-size:.8rem}
.ui-window-bar i{width:9px;height:9px;border-radius:50%;background:var(--line,#ddd);display:inline-block}
.ui-window-bar span{margin:0 auto}
.ui-app{display:grid;grid-template-columns:200px 1fr;min-height:320px}
.ui-sidebar{border-right:1px solid var(--line,#e5e7eb);padding:14px;display:grid;gap:2px;align-content:start;font-size:.9rem}
.ui-sidebar a,.ui-sidebar span{display:block;padding:7px 10px;border-radius:var(--radius,6px);color:var(--muted,#666);text-decoration:none}
.ui-sidebar .is-current{background:var(--line,#f1f1f1);color:var(--ink,#111)}
.ui-main{padding:18px 20px;display:grid;gap:14px;align-content:start}
.ui-phone{width:min(300px,100%);margin-inline:auto;border:8px solid var(--ink,#111);border-radius:36px;background:var(--bg,#fff);overflow:hidden;padding:18px 14px;display:grid;gap:12px}
.ui-chip{display:inline-block;border:1px solid var(--line,#ddd);border-radius:999px;padding:2px 10px;font-size:.8rem;color:var(--muted,#555);background:var(--bg,#fff)}
.ui-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--muted,#999);margin-right:6px}
.ui-dot.is-accent{background:var(--accent,#2563eb)}.ui-dot.is-ink{background:var(--ink,#111)}
.ui-row{display:grid;grid-template-columns:auto 1fr auto auto;gap:14px;align-items:center;padding:12px 14px;border-top:1px solid var(--line,#e5e7eb)}
.ui-row[hidden]{display:none}
.ui-row small{display:block;color:var(--muted,#777)}
.ui-kpi{border:1px solid var(--line,#e5e7eb);border-radius:var(--radius,8px);padding:12px 14px}
.ui-kpi b{display:block;font-size:1.6rem;line-height:1.2}
.ui-float{border:1px solid var(--line,#e5e7eb);border-radius:calc(var(--radius,8px) + 2px);background:var(--bg,#fff);padding:14px 16px;box-shadow:0 12px 32px rgba(0,0,0,.1);font-size:.9rem}
.ui-sample{font-size:.75rem;color:var(--muted,#777)}
@media (max-width:700px){.ui-app{grid-template-columns:1fr}.ui-sidebar{display:none}}`;

export const KIT_IDS = KIT.map((k) => k.id);
export const kitCatalog = () => KIT.map((k) => `- ${k.id}: ${k.use}.`).join("\n");

/** Resolves the planner's picks (unknown names dropped; the UI blocks come with any pick). */
export function pickKit(ids: unknown): KitModule[] {
  const want = new Set((Array.isArray(ids) ? ids : []).map((x) => String(x).toLowerCase().trim()).filter((x) => KIT_IDS.includes(x)));
  return KIT.filter((k) => want.has(k.id));
}

/** The two files written into the draft, and the tags that load them. Returns nothing when no module was chosen. */
export function buildKit(mods: KitModule[]): { files: DraftFile[]; head: string; body: string; doc: string } {
  if (!mods.length) return { files: [], head: "", body: "", doc: "" };
  const calls = mods.map((m) => `${m.id}()`).join(";");
  const js = `(function(){try{${BASE_JS}${mods.map((m) => m.js).join("")}${calls};d.documentElement.classList.add('js');}catch(e){}})();\n`;
  const css = [UI_CSS, ...mods.map((m) => m.css)].filter(Boolean).join("\n") + "\n";
  const doc = `MOTION KIT ALREADY LOADED (js/kit.js and css/kit.css; do not write these effects again in main.js). Drive it with data attributes in plain HTML:\n${mods.map((m) => `- ${m.id}: ${m.doc}`).join("\n")}\nProduct mockups are built from page elements, not pictures: .ui-window (with .ui-window-bar), .ui-app with .ui-sidebar and .ui-main, .ui-phone, .ui-row, .ui-chip, .ui-dot (.is-accent, .is-ink), .ui-kpi, .ui-float, .ui-sample. Their words and numbers come from the client's own product; any sample figure is marked with a small .ui-sample note "Sample data".`;
  return { files: [{ path: "js/kit.js", content: js }, { path: "css/kit.css", content: css }], head: `<link rel="stylesheet" href="css/kit.css">`, body: `<script src="js/kit.js"></script>`, doc };
}
