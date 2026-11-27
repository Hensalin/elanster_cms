import type { OpenBrowser } from "./rendercheck";
/* The reference BLUEPRINT: what a person sees when they study a page section by section before rebuilding it, read from the live page in a real browser (no AI).
   Screenshots alone lost the structure: an agent saw "a phone and some cards" and wrote a generic section, where Claude, given the same reference, rebuilt the
   composition (a centred phone with four floating cards of named kinds, a plan list with a dark panel of ticks and crosses) and only changed what was in it.
   For every top-level section this lists: its place and ground, its layout (centred, split, columns), the small label above the heading, the heading with its
   two-tone or accent words, repeated components (cards, rows, logos) with what one of them holds, pictures and mock-ups (phones, floating cards, wide pictures),
   controls (tabs, toggles, accordions, forms, marquees) and motion hooks. The same script runs on the built site, so the two can be compared section by section.
   The words it quotes are the REFERENCE's, given only so its job and its heading pattern can be recognised; they are never content for the client. */

export type BpCard = { n: number; w: number; h: number; has: string[]; sample: string };
export type BpSection = {
  i: number; y: number; h: number; tag: string; cls: string; ground: string; dark: boolean; gradient: boolean; layout: string;
  eyebrow?: string; heading?: { tag: string; text: string; size: number; weight: number; accents: string[]; align: string }; lead?: string;
  groups: BpCard[]; media: string[]; controls: string[]; motion: string[]; buttons: string[];
};
export type Blueprint = { url: string; height: number; libs: string[]; sections: BpSection[] };

/** Runs inside the page (ES5, no imports). Returns a Blueprint without url. Scroll the page to the bottom first so lazy parts exist. */
export const BLUEPRINT_SCRIPT = String.raw`(function(){
var H=document.documentElement.scrollHeight, W=innerWidth;
function vis(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'}
function abs(e){var r=e.getBoundingClientRect();return {x:Math.round(r.left),y:Math.round(r.top+scrollY),w:Math.round(r.width),h:Math.round(r.height)}}
function txt(e){return (e.innerText||e.textContent||'').replace(/\s+/g,' ').trim()}
function rgb(c){var m=/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c||'');return m?{r:+m[1],g:+m[2],b:+m[3],a:m[4]===undefined?1:+m[4]}:null}
function hex(c){var o=rgb(c);if(!o)return c;return '#'+[o.r,o.g,o.b].map(function(v){return ('0'+Math.round(v).toString(16)).slice(-2)}).join('')}
function lum(o){return (0.2126*o.r+0.7152*o.g+0.0722*o.b)/255}
function ground(e){var n=e;while(n&&n.nodeType===1){var s=getComputedStyle(n);var c=rgb(s.backgroundColor);if(s.backgroundImage&&s.backgroundImage!=='none'&&/gradient/.test(s.backgroundImage))return {c:c&&c.a>0.5?c:{r:250,g:250,b:250,a:1},grad:true};if(c&&c.a>0.5)return {c:c,grad:false};n=n.parentElement}return {c:{r:255,g:255,b:255,a:1},grad:false}}
// the sections: the element whose children stack down the page (most blocks over 120px tall, covering most of its height); fixed and absolute layers are ignored
function stack(el){var rs=[];[].forEach.call(el.children,function(c){if(!vis(c)||/^(SCRIPT|STYLE|NOSCRIPT|LINK)$/.test(c.tagName))return;var cs=getComputedStyle(c);var r=c.getBoundingClientRect();if(cs.position==='fixed'||(cs.position==='absolute'&&r.height<H*0.5))return;var y=r.top+scrollY;if(r.height>=120&&y>=-10&&y+r.height<=H+50)rs.push(r)});rs.sort(function(p,q){return p.top-q.top});var n=0,cover=0,bottom=-1e9;rs.forEach(function(r){if(r.top>=bottom-12){n++;cover+=r.height;bottom=r.bottom}});return {n:n,cover:cover}}
var root=document.body,best=-1;[].forEach.call(document.querySelectorAll('body, body *'),function(el){if(el.children.length<2)return;var r=el.getBoundingClientRect();if(r.height<H*0.5)return;var st=stack(el);if(st.n>=2&&st.cover>=r.height*0.6&&st.n>best){best=st.n;root=el}});
var secs=[];[].forEach.call(root.children,function(k){if(!vis(k)||/^(SCRIPT|STYLE|NOSCRIPT|LINK)$/.test(k.tagName))return;var cs=getComputedStyle(k);if(cs.position==='fixed'||cs.position==='absolute')return;var kb=abs(k);if(kb.h>=120&&kb.y>=-10&&kb.y+kb.h<=H+50)secs.push(k)});
// builders (Framer) nest the page many layers deep: then the sections are the outermost full-width bands shorter than half the page
if(secs.length<4){var bands=[].filter.call(document.querySelectorAll('body *'),function(e){if(!vis(e))return false;var cs=getComputedStyle(e);if(cs.position==='fixed')return false;var r=abs(e);return r.w>=W*0.8&&r.h>=120&&r.h<H*0.45&&r.y>=-10&&r.y+r.h<=H+50});
  var top=bands.filter(function(e){var p=e.parentElement;while(p&&p!==document.body){if(bands.indexOf(p)>=0)return false;p=p.parentElement}return true});
  top.sort(function(a,b){return abs(a).y-abs(b).y});var last=-1e9;var picked=[];top.forEach(function(e){var r=abs(e);if(r.y>=last-12){picked.push(e);last=r.y+r.h}});if(picked.length>secs.length)secs=picked}
var libs=[];if(window.gsap)libs.push('GSAP');if(window.ScrollTrigger)libs.push('ScrollTrigger');if(window.SplitText||window.SplitType)libs.push('split text');if(window.Lenis||document.documentElement.classList.contains('lenis'))libs.push('Lenis smooth scroll');if(window.Webflow)libs.push('Webflow interactions');if(window.Swiper)libs.push('Swiper');if(window.AOS)libs.push('AOS');if(document.querySelector('[data-framer-name],[data-framer-component-type]'))libs.push('Framer motion');
var out=secs.slice(0,24).map(function(s,i){
  var b=abs(s),g=ground(s),dark=lum(g.c)<0.35;
  var hs=[].filter.call(s.querySelectorAll('h1,h2,h3'),vis);var h=hs[0];var head=null,eyebrow=null,lead=null;
  if(h){var hc=getComputedStyle(h);var accents=[];
    // a heading written as several sibling lines of the same size (builders do "Powerful" + coloured "Features" + "To Manage...") is read as one heading
    var parts=[h],sib=h.nextElementSibling;while(sib&&parts.length<5){var ss=getComputedStyle(sib);if(parseFloat(ss.fontSize)>=parseFloat(hc.fontSize)*0.8&&txt(sib).length&&txt(sib).length<90&&!/^(P|UL|OL|A|BUTTON)$/.test(sib.tagName)){parts.push(sib);sib=sib.nextElementSibling}else break}
    var whole=parts.map(txt).join(' ');
    parts.slice(1).forEach(function(x){var xs=getComputedStyle(x);if(xs.color!==hc.color||xs.fontFamily!==hc.fontFamily||xs.fontStyle!==hc.fontStyle||(xs.backgroundImage&&xs.backgroundImage!=='none'))accents.push(txt(x)+' ('+(xs.fontStyle==='italic'?'italic ':'')+(xs.fontFamily!==hc.fontFamily?xs.fontFamily.split(',')[0].replace(/["']/g,'')+' ':'')+(xs.backgroundImage&&/gradient/.test(xs.backgroundImage)?'gradient':hex(xs.color))+')')});
    parts.forEach(function(pp){[].forEach.call(pp.querySelectorAll('span,em,strong,i,b,mark'),function(x){var xs=getComputedStyle(x);var t=txt(x);if(!t||t.length>60)return;if(xs.color!==hc.color||xs.fontFamily!==hc.fontFamily||xs.fontStyle!==hc.fontStyle||(xs.backgroundImage&&xs.backgroundImage!=='none'))accents.push(t+' ('+(xs.fontStyle==='italic'?'italic ':'')+(xs.fontFamily!==hc.fontFamily?xs.fontFamily.split(',')[0].replace(/["']/g,'')+' ':'')+(xs.backgroundImage&&/gradient/.test(xs.backgroundImage)?'gradient':hex(xs.color))+')')})});
    head={tag:h.tagName,text:whole.slice(0,140),size:Math.round(parseFloat(hc.fontSize)),weight:+hc.fontWeight,accents:accents.filter(function(a,j){return accents.indexOf(a)===j}).slice(0,4),align:hc.textAlign};
    // the small label just above the heading
    var p=h;for(var k=0;k<3&&p&&!eyebrow;k++){var prev=p.previousElementSibling;while(prev&&!vis(prev))prev=prev.previousElementSibling;if(prev){var t=txt(prev);var ps=getComputedStyle(prev);if(t&&t.length<70&&abs(prev).h<70){eyebrow=t+' ('+(parseFloat(ps.borderRadius)>12?'pill':'label')+(ps.textTransform==='uppercase'?', uppercase':'')+(ps.borderStyle!=='none'&&parseFloat(ps.borderWidth)>0?', outlined':'')+')'}break}p=p.parentElement}
    var last=parts[parts.length-1];var nx=last.nextElementSibling||(h.parentElement&&h.parentElement.nextElementSibling);if(nx&&nx.tagName==='P')lead=txt(nx).slice(0,140)}
  // layout: the widest row of large blocks
  var blocks=[].filter.call(s.querySelectorAll('div,article,figure,li,img,picture,a'),function(e){if(!vis(e))return false;var r=abs(e);return r.w>W*0.18&&r.w<W*0.95&&r.h>80});
  var rows={};blocks.forEach(function(e){var r=abs(e);var key=Math.round(r.y/40);(rows[key]=rows[key]||[]).push(r)});
  var cols=1;Object.keys(rows).forEach(function(k){var xs=[];rows[k].forEach(function(r){if(xs.every(function(x){return Math.abs(x-r.x)>40}))xs.push(r.x)});var n=xs.filter(function(x){return rows[k].some(function(r){return r.x===x&&!rows[k].some(function(o){return o!==r&&o.x<=r.x&&o.x+o.w>=r.x+r.w&&o.w>r.w})})}).length;if(n>cols&&n<=6)cols=n});
  var layout=(head&&head.align==='center'?'centred heading':'left heading')+(cols>1?', '+cols+' columns':'');
  // repeated components: 3 or more siblings of one kind
  var groups=[];var seen=[];[].forEach.call(s.querySelectorAll('*'),function(par){if(seen.indexOf(par)>=0||!vis(par))return;var ks=[].filter.call(par.children,function(c){return vis(c)&&abs(c).h>40&&abs(c).w>60});if(ks.length<3)return;var sig=function(c){return c.tagName+'.'+(c.className&&c.className.baseVal===undefined?String(c.className).split(' ')[0]:'')};var main=sig(ks[0]);var same=ks.filter(function(c){return sig(c)===main});if(same.length<3||same.length<ks.length*0.6)return;if(groups.some(function(g){return g.el.contains(par)}))return;
    var ex=same[0];var has=[];if(ex.querySelector('img,picture'))has.push('picture');if(ex.querySelector('svg')&&!ex.querySelector('img'))has.push('icon');if(ex.querySelector('h2,h3,h4,h5,h6,strong'))has.push('title');if(ex.querySelector('p'))has.push('text');if(ex.querySelector('a,button'))has.push('link or button');if(/[★⭐]/.test(txt(ex))||ex.querySelectorAll('svg').length>=5)has.push('stars');if(ex.querySelectorAll('li').length>=3)has.push('list of '+ex.querySelectorAll('li').length);if(/\$|€|£|\d+%|\d{2,}/.test(txt(ex)))has.push('numbers');
    var r=abs(ex);groups.push({el:par,n:same.length,w:r.w,h:r.h,has:has,sample:txt(ex).slice(0,90)});[].forEach.call(par.querySelectorAll('*'),function(x){seen.push(x)})});
  // pictures and mock-ups
  var media=[];var imgs=[].filter.call(s.querySelectorAll('img,picture,video,canvas,svg'),function(e){var r=abs(e);return vis(e)&&r.w>120&&r.h>80});
  imgs.slice(0,8).forEach(function(e){var r=abs(e);var kind=e.tagName==='VIDEO'?'video':e.tagName==='CANVAS'?'drawn canvas':e.tagName==='svg'?'drawing':'picture';var ratio=r.h/r.w;var desc=kind+' '+r.w+'x'+r.h;if(kind==='picture'&&ratio>1.6&&r.w<520)desc='PHONE-shaped picture '+r.w+'x'+r.h;if(r.w>W*0.6)desc='WIDE '+desc;var alt=e.getAttribute&&e.getAttribute('alt');if(alt)desc+=' "'+alt.slice(0,40)+'"';media.push(desc)});
  var floats=[].filter.call(s.querySelectorAll('div'),function(e){var st=getComputedStyle(e);var r=abs(e);return vis(e)&&st.position==='absolute'&&st.boxShadow!=='none'&&r.w>120&&r.h>60&&r.w<W*0.4});
  if(floats.length)media.push(floats.length+' floating card(s) over the picture: '+floats.slice(0,4).map(function(f){var t=txt(f);return '"'+t.slice(0,40)+'"'}).join(', '));
  var mocks=[].filter.call(s.querySelectorAll('div'),function(e){var r=abs(e);var st=getComputedStyle(e);return vis(e)&&r.w>=230&&r.w<=460&&r.h/r.w>1.7&&parseFloat(st.borderRadius)>=24});
  if(mocks.length&&!media.some(function(m){return /PHONE/.test(m)}))media.push('PHONE mock-up built in code ('+abs(mocks[0]).w+'x'+abs(mocks[0]).h+')');
  // controls
  var controls=[];var q=function(sel){return [].filter.call(s.querySelectorAll(sel),vis).length};
  if(q('[role=tab],.w-tab-link,[class*=tab-link]'))controls.push(q('[role=tab],.w-tab-link,[class*=tab-link]')+' tabs');
  if(q('details,[class*=accordion],[class*=faq-item],[class*=faq-question]'))controls.push('accordion of '+q('details,[class*=accordion-item],[class*=faq-item],[class*=faq-question]'));
  if(q('input[type=checkbox],input[type=radio],[role=switch],[class*=toggle],[class*=switch]'))controls.push('toggle or radio choice');
  if(q('input[type=email],input[type=text],textarea'))controls.push('form with '+q('input,textarea,select')+' field(s)');
  if(q('[class*=marquee],[class*=ticker],[class*=logo-slider],[class*=scroll-track]'))controls.push('moving strip (marquee)');
  if(q('.swiper,.w-slider,[class*=slider],[class*=carousel]'))controls.push('slider or carousel');
  var tick=s.querySelectorAll('[class*=check],[class*=tick]').length,cross=s.querySelectorAll('[class*=cross],[class*=close],[class*=minus]').length;if(tick>=3)controls.push('ticked list'+(cross>=1?' with crosses for what is not included':''));
  // motion hooks
  var motion=[];var wid=s.querySelectorAll('[data-w-id]').length;if(wid)motion.push(wid+' Webflow interaction(s)');
  var aos=s.querySelectorAll('[data-aos],[data-scroll],[data-animate],[class*=reveal],[class*=fade-]').length;if(aos)motion.push(aos+' scroll-reveal element(s)');
  var st=[].filter.call(s.querySelectorAll('*'),function(e){var p=getComputedStyle(e).position;return p==='sticky'}).length;if(st||getComputedStyle(s).position==='sticky')motion.push('sticky part');
  var split=s.querySelectorAll('.word,.char,.line,[class*=split]').length;if(split>5)motion.push('text split into words or letters ('+split+')');
  var anims=[];try{document.getAnimations().forEach(function(a){var t=a.effect&&a.effect.target;if(t&&s.contains(t)){var n=a.animationName||a.transitionProperty||'scripted';if(anims.indexOf(n)<0)anims.push(n)}})}catch(e){}if(anims.length)motion.push('running: '+anims.slice(0,5).join(', '));
  var buttons=[].filter.call(s.querySelectorAll('a,button'),function(e){var r=abs(e);var cs=getComputedStyle(e);return vis(e)&&r.h>=32&&r.h<=72&&txt(e).length<30&&(cs.backgroundColor!=='rgba(0, 0, 0, 0)'||parseFloat(cs.borderWidth)>0)}).slice(0,4).map(function(e){var cs=getComputedStyle(e);return '"'+txt(e)+'" ('+(parseFloat(cs.borderRadius)>=20?'pill':'rounded '+Math.round(parseFloat(cs.borderRadius))+'px')+(rgb(cs.backgroundColor)&&rgb(cs.backgroundColor).a>0.5?', filled '+hex(cs.backgroundColor):', outlined')+')'});
  return {i:i+1,y:b.y,h:b.h,tag:s.tagName.toLowerCase(),cls:String(s.className&&s.className.baseVal===undefined?s.className:'').split(' ').slice(0,2).join('.'),ground:hex('rgb('+g.c.r+','+g.c.g+','+g.c.b+')'),dark:dark,gradient:g.grad,layout:layout,eyebrow:eyebrow||undefined,heading:head||undefined,lead:lead||undefined,groups:groups.slice(0,4).map(function(g){return {n:g.n,w:g.w,h:g.h,has:g.has,sample:g.sample}}),media:media,controls:controls,motion:motion,buttons:buttons};
});
return {height:H,libs:libs,sections:out};
})()`;

/** Opens a page in an already open browser (desktop 1440), scrolls down so lazy parts and scroll animations run, and reads its blueprint. */
export async function readBlueprint(b: OpenBrowser, url: string, whose: "reference" | "site" = "reference"): Promise<{ bp: Blueprint; text: string }> {
  const { cdp, sessionId: s } = b; const T = 20_000; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, s, T);
  const loaded = new Promise<void>((r) => { const off = cdp.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, 20_000); });
  await cdp.send("Page.navigate", { url }, s, T); await loaded; await wait(2000);
  const ev = async <T>(expression: string) => ((await cdp.send("Runtime.evaluate", { expression, returnByValue: true }, s, T)) as { result?: { value?: T } }).result?.value;
  const h = (await ev<number>("document.documentElement.scrollHeight")) ?? 900;
  for (let y = 0; y < Math.min(h, 30_000); y += 600) { await ev(`window.scrollTo(0,${y})`); await wait(180); }
  await wait(800); await ev("window.scrollTo(0,0)"); await wait(400);
  const got = await ev<Omit<Blueprint, "url">>(BLUEPRINT_SCRIPT);
  const bp: Blueprint = { url, height: got?.height ?? h, libs: got?.libs ?? [], sections: got?.sections ?? [] };
  return { bp, text: blueprintText(bp, whose) };
}

/** The blueprint as the agent reads it: one block per section. */
export function blueprintText(bp: Blueprint, whose: "reference" | "site" = "reference"): string {
  if (!bp.sections.length) return "";
  const lines = bp.sections.map((s) => {
    const parts = [
      `S${s.i} <${s.tag}${s.cls ? `.${s.cls}` : ""}> at ${s.y}px, ${s.h}px tall, ${s.dark ? "DARK" : "light"} ground ${s.ground}${s.gradient ? " (gradient)" : ""}; ${s.layout}`,
      s.eyebrow ? `  label above heading: ${s.eyebrow}` : "",
      s.heading ? `  ${s.heading.tag} ${s.heading.size}px/${s.heading.weight}: "${s.heading.text}"${s.heading.accents.length ? ` - accent words: ${s.heading.accents.join("; ")}` : ""}` : "",
      s.lead ? `  lead: "${s.lead}"` : "",
      ...s.groups.map((g) => `  repeated: ${g.n} x ${g.w}x${g.h} blocks, each with ${g.has.join(", ") || "text"} - e.g. "${g.sample}"`),
      s.media.length ? `  pictures and mock-ups: ${s.media.join("; ")}` : "",
      s.controls.length ? `  controls: ${s.controls.join("; ")}` : "",
      s.buttons.length ? `  buttons: ${s.buttons.join(", ")}` : "",
      s.motion.length ? `  motion: ${s.motion.join("; ")}` : "",
    ];
    return parts.filter(Boolean).join("\n");
  });
  const head = whose === "reference"
    ? `BLUEPRINT OF THE REFERENCE (read from its live page in a real browser; ${bp.sections.length} sections, ${bp.height}px tall${bp.libs.length ? `; motion made with ${bp.libs.join(", ")}` : ""}). The quoted words are the reference's, shown only so each section's job and heading pattern can be recognised; never use them as the client's content.`
    : `BLUEPRINT OF YOUR SITE (${bp.sections.length} sections, ${bp.height}px tall${bp.libs.length ? `; ${bp.libs.join(", ")}` : ""}).`;
  return `${head}\n${lines.join("\n")}`;
}
