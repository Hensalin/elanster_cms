import type { DraftFile } from "@/db/schema";

/* A copied FRAMER site cannot keep Framer's own script: the page's texts, colours and links are compiled into that script, so when it runs in the
   browser it rebuilds the page and puts the reference's words back over the client's (measured on accrue.framer.ai: every rewritten text reverted).
   It is also Framer's code, loaded from Framer's servers. So the copy becomes plain HTML, CSS and JS: Framer's script, its preloads, its hand-over data
   and its visit counter are removed, and a small script of our own (js/static-motion.js) does what the page needs Framer for:
   - elements Framer starts hidden for an entrance (opacity 0.001, or 0 with a move) fade and slide in when scrolled to, staggered within their parent;
   - scrolling strips (Framer "tickers") get their items doubled and move in a loop;
   - the phone menu button opens and closes the phone menu.
   What it cannot bring back: content that only exists inside Framer's script (closed FAQ answers, other tab panels, carousel slides). Those are reported. */

export const STATIC_JS = `(function(){
var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches,IO="IntersectionObserver" in window;
function hidden(el){var s=el.getAttribute("style")||"";if(/opacity:\\s*0\\.001/.test(s))return true;if(!/opacity:\\s*0(;|$)/.test(s))return false;if(el.tagName==="CANVAS"||el.closest("nav,[data-framer-name*='Nav'],[data-framer-name*='Menu']"))return false;if(/position:\\s*absolute/.test(s)&&/background/.test(s))return false;return /transform|will-change|transform-origin/.test(s)}
function show(el,i){var word=getComputedStyle(el).display==="inline-block"&&el.tagName==="SPAN";el.style.transition="opacity .7s cubic-bezier(.2,.7,.2,1),transform .7s cubic-bezier(.2,.7,.2,1)";el.style.transitionDelay=(Math.min(i,word?30:8)*(word?40:90))+"ms";el.style.opacity="1";el.style.transform="none"}
var all=[].slice.call(document.querySelectorAll("[style*='opacity']")).filter(hidden);
all.forEach(function(el){var s=el.getAttribute("style")||"";if(/opacity:\\s*0\\.001/.test(s)&&!/translate[XY]\\((?!0px)/.test(s))el.style.transform="translateY(14px)"});
if(reduce||!IO){all.forEach(function(el){el.style.opacity="1";el.style.transform="none"})}
else{var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;var el=e.target,p=el.parentElement,sib=p?[].slice.call(p.children).filter(function(c){return all.indexOf(c)>=0}):[el];show(el,Math.max(0,sib.indexOf(el)));io.unobserve(el)})},{threshold:0.1,rootMargin:"0px 0px -5% 0px"});all.forEach(function(el){io.observe(el)})}
[].slice.call(document.querySelectorAll("li.ticker-item")).map(function(li){return li.parentElement}).filter(function(ul,i,a){return a.indexOf(ul)===i}).forEach(function(ul){
var col=getComputedStyle(ul).flexDirection.indexOf("column")===0;ul.style.opacity="1";ul.style.transform="none";if(reduce)return;
[].slice.call(ul.children).forEach(function(li){var c=li.cloneNode(true);c.setAttribute("aria-hidden","true");ul.appendChild(c)});
var box=ul.parentElement;if(box)box.style.overflow="hidden";ul.style.animation=(col?"sm-up":"sm-left")+" "+Math.max(14,ul.children.length*3)+"s linear infinite";
ul.addEventListener("mouseenter",function(){ul.style.animationPlayState="paused"});ul.addEventListener("mouseleave",function(){ul.style.animationPlayState="running"})});
var st=document.createElement("style");st.textContent="@keyframes sm-left{to{transform:translateX(-50%)}}@keyframes sm-up{to{transform:translateY(-50%)}}";document.head.appendChild(st);
var btns=[].slice.call(document.querySelectorAll("[data-framer-name='Hamburger'],[data-framer-name*='Hamburger Icon']"));
var menus=[].slice.call(document.querySelectorAll("[data-framer-name='Mobile Nav Links']"));
function bg(el){for(var e=el;e;e=e.parentElement){var c=getComputedStyle(e).backgroundColor;if(c&&c!=="transparent"&&!/rgba\\([^)]*,\\s*0\\)$/.test(c))return c}return "#fff"}
menus.forEach(function(m){m.style.transition="opacity .25s";m.style.pointerEvents="none";var c=getComputedStyle(m).backgroundColor;if(!c||c==="transparent"||/,\\s*0\\)$/.test(c))m.style.backgroundColor=bg(m.parentElement)||bg(document.body)});
btns.forEach(function(b){b.style.cursor="pointer";b.setAttribute("role","button");b.setAttribute("tabindex","0");b.setAttribute("aria-label","Open menu");b.setAttribute("aria-expanded","false");
function t(){var open=b.getAttribute("aria-expanded")!=="true";btns.forEach(function(x){x.setAttribute("aria-expanded",String(open))});menus.forEach(function(m){m.style.opacity=open?"1":"0";m.style.pointerEvents=open?"auto":"none";
var p=m.parentElement;for(var i=0;i<6&&p&&p!==document.body;i++,p=p.parentElement){if(open){if(p.dataset.smH===undefined){p.dataset.smH=p.style.height;p.dataset.smO=p.style.overflow}var cs=getComputedStyle(p);if(cs.overflow!=="visible"||/px$/.test(p.style.height)){p.style.height="auto";p.style.overflow="visible"}}else if(p.dataset.smH!==undefined){p.style.height=p.dataset.smH;p.style.overflow=p.dataset.smO}
if(/nav|navigation|header/i.test(p.getAttribute("data-framer-name")||"")&&getComputedStyle(p).position!=="static")break}})}
b.addEventListener("click",t);b.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();t()}})});
})();
`;

const NOSCRIPT = `<noscript><style>[style*="opacity:0.001"]{opacity:1!important;transform:none!important}</style></noscript>`;

export const isFramer = (html: string) => /data-framer-bundle|__framer__handoverData|framerusercontent\.com\/sites\/[^"']+\.mjs/i.test(html);

export type StaticReport = { pages: number; scripts: number; hidden: number; lost: string[] };

/** Turns a copied Framer site into plain HTML/CSS/JS (see the note above). Pages that are not Framer pages are returned unchanged. */
export function framerStatic(files: DraftFile[]): { files: DraftFile[]; report: StaticReport } {
  const report: StaticReport = { pages: 0, scripts: 0, hidden: 0, lost: [] };
  const taken = new Set(files.map((f) => f.path)); const jsPath = taken.has("js/static-motion.js") ? "js/static-motion-site.js" : "js/static-motion.js";
  let any = false;
  const out = files.map((f) => {
    if (f.b64 || !/\.html?$/i.test(f.path) || !isFramer(f.content)) return f;
    any = true; report.pages++;
    let html = f.content; const before = html.length;
    const drops = [
      /<script\b[^>]*data-framer-bundle[^>]*>\s*<\/script>/gi,
      /<script\b[^>]*src="[^"]*framerusercontent\.com[^"]*\.mjs"[^>]*>\s*<\/script>/gi,
      /<script\b[^>]*type="framer\/handover"[^>]*>[\s\S]*?<\/script>/gi,
      /<script\b[^>]*src="https:\/\/events\.framer\.com[^"]*"[^>]*>\s*<\/script>/gi,
      /<link\b[^>]*rel="modulepreload"[^>]*>/gi,
      /<meta\b[^>]*name="framer-search-index[^"]*"[^>]*>/gi,
      /<link\b[^>]*href="[^"]*framerusercontent\.com[^"]*\.mjs"[^>]*>/gi,
    ];
    for (const re of drops) html = html.replace(re, () => { report.scripts++; return ""; });
    report.hidden += (html.match(/opacity:\s*0\.001/g) ?? []).length;
    const up = f.path.includes("/") ? "../".repeat(f.path.split("/").length - 1) : "";
    if (!html.includes(jsPath)) html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `<script src="${up}${jsPath}"></script>\n</body>`) : html + `<script src="${up}${jsPath}"></script>`;
    if (!html.includes("opacity:0.001\"]{opacity:1")) html = html.replace(/<\/head>/i, `${NOSCRIPT}\n</head>`);
    const names = new Set([...html.matchAll(/data-framer-name="([^"]*)"/g)].map((m) => m[1]));
    if ([...names].some((n) => /^Question\b/.test(n)) && names.has("Closed")) report.lost.push(`${f.path}: closed FAQ answers`);
    if ([...names].some((n) => /\bTab\b/.test(n))) report.lost.push(`${f.path}: tab panels other than the first`);
    if (/Slideshow|Carousel|Slider/i.test([...names].join(" "))) report.lost.push(`${f.path}: slideshow slides after the first`);
    return html.length === before && !any ? f : { ...f, content: html };
  });
  return { files: any ? [...out, { path: jsPath, content: STATIC_JS }] : files, report };
}
