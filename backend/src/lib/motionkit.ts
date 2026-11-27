import type { DraftFile } from "@/db/schema";

/* The motion kit: our own small, dependency-free, tested building blocks for pages that move the way the best SaaS and product sites do. A scroll-linked step list with
   a sticky menu, tabs that switch product screens, filter chips that filter, counters and progress bars that run when seen, a marquee, reveals, parallax, a header that
   reacts to scrolling. Each module is driven by data attributes in the page's plain HTML, so the words stay editable text. Nothing is loaded from outside, nothing uses eval,
   the page is complete without JavaScript (the script adds the "js" class only after it started), and everything respects reduced motion. The plan picks the modules the
   design truly uses; only those are written into js/kit.js and css/kit.css. The UI building blocks (windows, phones, chips, bars) are plain CSS classes that use the site's
   own colour variables (--bg, --ink, --muted, --line, --accent, --on-accent, --radius). */

export type KitModule = { id: string; use: string; doc: string; js: string; css: string };

const BASE_JS = String.raw`var d=document,rm=matchMedia('(prefers-reduced-motion: reduce)').matches,io=function(fn,o){return 'IntersectionObserver' in window?new IntersectionObserver(fn,o):null;},each=function(sel,fn,root){[].slice.call((root||d).querySelectorAll(sel)).forEach(fn);},whenShown=function(el,fn){var seen=false,panel=el.closest?el.closest('[data-step-panel]'):null,o=io(function(es){es.forEach(function(e){if(e.isIntersecting&&!seen){seen=true;fn(el);if(!panel)o.unobserve(el);}});},{threshold:.35});if(o)o.observe(el);else fn(el);if(panel&&'MutationObserver' in window){var was=panel.classList.contains('is-active');new MutationObserver(function(){var now=panel.classList.contains('is-active');if(now&&!was){seen=true;fn(el);}was=now;}).observe(panel,{attributes:true,attributeFilter:['class']});}};`;

export const KIT: KitModule[] = [
  { id: "stagger", use: "makes every child of a container enter one after another (a list, a grid of cards, the content of a section): the way the reference animates nearly every line and card; needs reveal",
    doc: `data-stagger="rise|fade|left|right|scale" on a container (a section's content block, a list, a grid): each direct child enters in turn, about 70 ms apart. Put it on EVERY list, grid, card row and content block so the page animates throughout, not only the headings. Optional data-stagger-step="90" (ms).`,
    js: String.raw`function stagger(){each('[data-stagger]',function(root){var kind=root.getAttribute('data-stagger')||'rise',step=parseInt(root.getAttribute('data-stagger-step'),10)||70,kids=[].slice.call(root.children);kids.forEach(function(k,i){if(!k.hasAttribute('data-reveal')){k.setAttribute('data-reveal',kind);k.setAttribute('data-delay',String(Math.min(i*step,700)));}});});}`,
    css: "" },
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
  { id: "typing", use: "a chat that types out: a question appears, then the answer is typed (the Accrue 'Ask anything' screen); replays when its step becomes active",
    doc: `<div class="ui-chat" data-typing><p data-type="user">The question</p><p data-type="bot">The answer, typed out letter by letter.</p></div>. Messages show one after another; a "bot" message types. Without JavaScript all messages show.`,
    js: String.raw`function typing(){each('[data-typing]',function(root){var msgs=[].slice.call(root.querySelectorAll('[data-type]'));if(!msgs.length||rm)return;msgs.forEach(function(m){m.setAttribute('data-full',m.textContent);});var token=0;function reset(){msgs.forEach(function(m){m.classList.remove('is-typing');m.textContent=m.getAttribute('data-full');m.hidden=true;});}reset();function play(){var t=++token,i=0;reset();(function next(){if(t!==token||i>=msgs.length)return;var m=msgs[i++];m.hidden=false;var full=m.getAttribute('data-full');if(m.getAttribute('data-type')==='bot'){m.textContent='';m.classList.add('is-typing');var k=0;(function tick(){if(t!==token)return;k+=2;m.textContent=full.slice(0,k);if(k<full.length)setTimeout(tick,22);else{m.classList.remove('is-typing');setTimeout(next,500);}})();}else setTimeout(next,700);})();}whenShown(root,play);});}`,
    css: String.raw`[data-type]{max-width:82%;margin:0 0 10px;padding:10px 14px;border-radius:14px;font-size:.92rem;line-height:1.5}
[data-type=user]{margin-left:auto;background:var(--ink,#111);color:var(--bg,#fff)}
[data-type=bot]{background:var(--bg-alt,#f4f4f5);color:var(--ink,#111)}
[data-type][hidden]{display:none}[data-type].is-typing::after{content:"|";margin-left:1px;opacity:.6}` },
  { id: "flow", use: "a workflow graph that runs: nodes switch on one after another and the connecting lines move (the Accrue 'Flow automation' screen); replays when its step becomes active",
    doc: `<div class="ui-flow" data-flow><div data-flow-node>Trigger</div><svg><path data-flow-line d="M0 10H60"/></svg><div data-flow-node class="is-core">Action</div>...</div>. Nodes light in order; each line after a node animates. Give every node and line the attribute; order in the page is the order they run. Without JavaScript all nodes show.`,
    js: String.raw`function flow(){each('[data-flow]',function(root){var nodes=[].slice.call(root.querySelectorAll('[data-flow-node]')),lines=[].slice.call(root.querySelectorAll('[data-flow-line]'));if(!nodes.length||rm)return;var token=0;function play(){var t=++token,i=0;nodes.forEach(function(n){n.classList.remove('is-on');});lines.forEach(function(l){l.classList.remove('is-live');});(function step(){if(t!==token||!root.isConnected)return;if(i<nodes.length){nodes[i].classList.add('is-on');if(lines[i])lines[i].classList.add('is-live');i++;setTimeout(step,650);}else setTimeout(play,3000);})();}root.classList.add('is-armed');whenShown(root,play);});}`,
    css: String.raw`.js [data-flow].is-armed [data-flow-node]{opacity:.45;transition:opacity .4s,background .4s,color .4s}
.js [data-flow].is-armed [data-flow-node].is-on{opacity:1}
[data-flow-node]{border:1px solid var(--line,#ddd);border-radius:var(--radius,8px);padding:10px 14px;background:var(--bg,#fff);font-size:.85rem}
[data-flow-node].is-core.is-on{background:var(--ink,#111);color:var(--bg,#fff);border-color:var(--ink,#111)}
[data-flow-line]{fill:none;stroke:var(--muted,#888);stroke-width:1.5;stroke-dasharray:4 4;opacity:.45}
[data-flow-line].is-live{opacity:1;stroke:var(--ink,#111);animation:kit-dash 1s linear infinite}
@keyframes kit-dash{to{stroke-dashoffset:-16}}
@media (prefers-reduced-motion:reduce){[data-flow-line].is-live{animation:none}}` },
  { id: "spark", use: "a small line chart that draws itself (inside stat cards)",
    doc: `<span data-spark="3,5,4,8,7,10"></span> (the numbers are the points; colour is the text colour; size the span with CSS, e.g. width 100px, height 28px). The line draws once when seen.`,
    js: String.raw`function spark(){each('[data-spark]',function(el){var pts=(el.getAttribute('data-spark')||'').split(',').map(Number).filter(function(n){return !isNaN(n);});if(pts.length<2||el.getAttribute('data-ready'))return;el.setAttribute('data-ready','1');var w=100,h=28,mn=Math.min.apply(null,pts),mx=Math.max.apply(null,pts),rg=(mx-mn)||1,ns='http://www.w3.org/2000/svg',s=d.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 '+w+' '+h);s.setAttribute('preserveAspectRatio','none');s.setAttribute('aria-hidden','true');s.setAttribute('class','kit-spark');var p=d.createElementNS(ns,'polyline');p.setAttribute('points',pts.map(function(v,i){return (i*w/(pts.length-1)).toFixed(1)+','+(h-2-((v-mn)/rg)*(h-4)).toFixed(1);}).join(' '));p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.5');p.setAttribute('vector-effect','non-scaling-stroke');p.setAttribute('pathLength','1');s.appendChild(p);el.appendChild(s);if(rm)return;p.style.strokeDasharray='1';p.style.strokeDashoffset='1';whenShown(el,function(){p.style.transition='none';p.style.strokeDashoffset='1';void p.getBoundingClientRect();p.style.transition='stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1)';p.style.strokeDashoffset='0';});});}`,
    css: String.raw`[data-spark]{display:inline-block;width:100px;height:28px;color:var(--accent,#2563eb)}.kit-spark{width:100%;height:100%;display:block}` },
  { id: "dots", use: "a dotted progress bar that fills (the Accrue 'plan attainment' bar)",
    doc: `<div data-dots="86" data-dots-count="24">86%</div> (the number is the share filled; the text inside is replaced by the dots and kept as the accessible label).`,
    js: String.raw`function dots(){each('[data-dots]',function(el){var pct=Math.max(0,Math.min(100,parseFloat(el.getAttribute('data-dots'))||0)),n=parseInt(el.getAttribute('data-dots-count'),10)||24,label=el.textContent.trim()||pct+'%';el.textContent='';var cells=[];for(var i=0;i<n;i++){var c=d.createElement('i');c.className='kit-dot';el.appendChild(c);cells.push(c);}var on=Math.round(n*pct/100);el.setAttribute('role','img');el.setAttribute('aria-label',label);function fill(){cells.forEach(function(c,i){c.classList.toggle('is-on',i<on);c.style.transitionDelay=rm?'0ms':(i*25)+'ms';});}if(rm){fill();return;}whenShown(el,function(){cells.forEach(function(c){c.classList.remove('is-on');});void el.offsetWidth;fill();});});}`,
    css: String.raw`[data-dots]{display:flex;gap:4px;flex-wrap:nowrap;align-items:center}
.kit-dot{display:block;flex:1;max-width:10px;aspect-ratio:1;border-radius:2px;background:var(--line,#e5e7eb);transition:background .3s}
.kit-dot.is-on{background:var(--ink,#111)}` },
  { id: "orbit", use: "icons placed on a circle that slowly turns (an integrations visual)",
    doc: `<div data-orbit><span><svg>...</svg></span><span>...</span><span>...</span></div> (each child holds ONE inner element; the circle turns slowly and the icons stay upright; size it with CSS width, radius with --r).`,
    js: String.raw`function orbit(){each('[data-orbit]',function(el){var kids=[].slice.call(el.children);kids.forEach(function(k,i){k.style.setProperty('--i',i);k.style.setProperty('--n',kids.length);});});}`,
    css: String.raw`[data-orbit]{--r:min(38vw,130px);position:relative;width:min(100%,360px);aspect-ratio:1;margin-inline:auto;animation:kit-orbit 60s linear infinite}
[data-orbit]>*{position:absolute;top:50%;left:50%;width:48px;height:48px;margin:-24px;display:grid;place-items:center;border-radius:50%;background:var(--bg,#fff);border:1px solid var(--line,#e5e7eb);transform:rotate(calc(360deg / var(--n,6) * var(--i,0))) translate(var(--r)) rotate(calc(-360deg / var(--n,6) * var(--i,0)))}
[data-orbit]>*>*{display:block;animation:kit-orbit 60s linear infinite reverse}
@keyframes kit-orbit{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){[data-orbit],[data-orbit]>*>*{animation:none}}` },
  { id: "ruler", use: "tabs with a ruler of tick marks and a marker that slides to the chosen tab (the Accrue use-case tabs; add data-ruler to a data-tabs block)",
    doc: `<div data-tabs data-ruler> ... the same markup as tabs ... </div> (a ruler and a sliding marker appear under the tab list).`,
    js: String.raw`function ruler(){each('[data-tabs][data-ruler]',function(root){var list=root.querySelector('[role="tablist"]');if(!list)return;var ind=d.createElement('span');ind.className='kit-ruler-ind';ind.setAttribute('aria-hidden','true');list.appendChild(ind);function place(){var a=list.querySelector('[aria-selected="true"]');if(!a)return;var lb=list.getBoundingClientRect(),ab=a.getBoundingClientRect();ind.style.left=(ab.left-lb.left+ab.width/2)+'px';}place();root.addEventListener('click',function(){setTimeout(place,0);});root.addEventListener('keydown',function(){setTimeout(place,0);});addEventListener('resize',place);});}`,
    css: String.raw`[data-ruler] [role=tablist]{position:relative;justify-content:space-between;border-bottom:0;padding-bottom:30px}
[data-ruler] [role=tab]{border-bottom:0;flex:1;text-align:center}
[data-ruler] [role=tablist]::after{content:"";position:absolute;left:0;right:0;bottom:8px;height:12px;background:repeating-linear-gradient(90deg,var(--line,#ddd) 0 1px,transparent 1px 14px)}
.kit-ruler-ind{position:absolute;bottom:4px;width:2px;height:20px;background:var(--ink,#111);transform:translateX(-1px);transition:left .4s cubic-bezier(.22,1,.36,1)}
@media (prefers-reduced-motion:reduce){.kit-ruler-ind{transition:none}}` },
  { id: "menu", use: "a dropdown menu in the header (Solutions, Company): opens on click, closes on Escape or a click outside",
    doc: `<div data-menu><button type="button" data-menu-button aria-expanded="false">Solutions</button><div data-menu-panel><a href="...">...</a></div></div>.`,
    js: String.raw`function menu(){each('[data-menu]',function(root){var btn=root.querySelector('[data-menu-button]'),panel=root.querySelector('[data-menu-panel]');if(!btn||!panel)return;function set(o){btn.setAttribute('aria-expanded',o?'true':'false');panel.hidden=!o;}set(false);btn.addEventListener('click',function(e){e.stopPropagation();set(btn.getAttribute('aria-expanded')!=='true');});d.addEventListener('click',function(e){if(!root.contains(e.target))set(false);});root.addEventListener('keydown',function(e){if(e.key==='Escape'){set(false);btn.focus();}});});}`,
    css: String.raw`[data-menu]{position:relative;display:inline-block}
[data-menu-button]{appearance:none;background:none;border:0;font:inherit;color:inherit;cursor:pointer;padding:6px 0}
[data-menu-panel]{position:absolute;top:calc(100% + 8px);left:0;min-width:220px;background:var(--bg,#fff);border:1px solid var(--line,#e5e7eb);border-radius:var(--radius,8px);padding:8px;z-index:70;display:grid;gap:2px}
[data-menu-panel][hidden]{display:none}[data-menu-panel] a{padding:8px 10px;border-radius:6px;color:var(--ink,#111);text-decoration:none}[data-menu-panel] a:hover{background:var(--line,#f1f1f1)}` },
  { id: "scramble", use: "the letters of short labels and buttons run through random characters and settle, once when seen and again on hover (the Accrue label and button effect)",
    doc: `data-scramble on a short text element with no child elements (a label, a button's text span, a nav link). Best in a monospace font so nothing shifts. It replays on hover and keyboard focus of the nearest link or button; still for reduced motion.`,
    js: String.raw`function scramble(){each('[data-scramble]',function(el){if(el.children.length)return;var t=el.textContent;if(!t.trim())return;var host=el.closest('a,button')||el,busy=false,chars='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%/_';function run(){if(busy||rm)return;busy=true;var n=0,len=t.length,steps=Math.min(16,len+6);var id=setInterval(function(){n++;var out='';for(var i=0;i<len;i++){var c=t[i];out+=(c===' '||i<(n/steps)*len)?c:chars[(Math.random()*chars.length)|0];}el.textContent=out;if(n>=steps){clearInterval(id);el.textContent=t;busy=false;}},34);}host.addEventListener('mouseenter',run);host.addEventListener('focus',run,true);var o=io(function(es){if(es[0].isIntersecting){run();if(o)o.disconnect();}},{threshold:0.6});if(o)o.observe(el);});}`,
    css: String.raw`[data-scramble]{font-variant-ligatures:none}` },
  { id: "art", use: "an animated brushed-metal canvas behind a hero product window (drawn with our own code, no 3D library; paused off screen, still for reduced motion)",
    doc: `<canvas data-art="metal" class="ui-art"></canvas> inside a positioned box; size it with CSS (the canvas fills its box). Decorative: it is hidden from screen readers. Tint it to the theme with hex colours on the canvas or a parent: --art-light (the shine), --art-mid (the body), --art-dark (the grooves); without them it is silver.`,
    js: String.raw`function art(){each('canvas[data-art]',function(cv){var ctx=cv.getContext&&cv.getContext('2d');if(!ctx)return;cv.setAttribute('aria-hidden','true');var cs=getComputedStyle(cv);function rgb(v,def){var m=/^#([0-9a-f]{6})$/i.exec((cs.getPropertyValue(v)||'').trim());if(!m)return def;var n=parseInt(m[1],16);return [(n>>16)&255,(n>>8)&255,n&255].join(',');}var L=rgb('--art-light','255,255,255'),M=rgb('--art-mid','150,152,158'),D=rgb('--art-dark','30,32,36');var dpr=Math.min(2,devicePixelRatio||1),W=2,H=2,t=0,vis=true,tick=0;function draw(){ctx.clearRect(0,0,W,H);var bands=14,span=Math.hypot(W,H),bw=span/bands;ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-0.9);for(var i=-2;i<bands+2;i++){var x=-span/2+i*bw+((t*bw*0.15)%(bw*2)),g=ctx.createLinearGradient(x,0,x+bw,0),k=(Math.sin(i*1.7+t*0.6)+1)/2;g.addColorStop(0,'rgba('+L+','+(0.55+0.3*k).toFixed(2)+')');g.addColorStop(0.45,'rgba('+M+','+(0.25+0.4*k).toFixed(2)+')');g.addColorStop(0.55,'rgba('+D+','+(0.1+0.35*k).toFixed(2)+')');g.addColorStop(1,'rgba('+L+',0.5)');ctx.fillStyle=g;ctx.fillRect(x,-span/2,bw,span);}ctx.restore();}function size(){var r=cv.getBoundingClientRect();W=Math.max(2,Math.round(r.width*dpr));H=Math.max(2,Math.round(r.height*dpr));cv.width=W;cv.height=H;draw();}size();addEventListener('resize',size);if(rm)return;var o=io(function(es){vis=es[0].isIntersecting;},{threshold:0});if(o)o.observe(cv);(function loop(){tick++;if(vis&&!d.hidden&&tick%2===0){t+=0.032;draw();}requestAnimationFrame(loop);})();});}`,
    css: String.raw`canvas[data-art]{display:block;width:100%;height:100%;position:absolute;inset:0}.ui-art-box{position:relative;overflow:hidden;background:var(--bg-alt,#f4f4f5)}` },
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
.ui-frame{position:relative}
.ui-frame::before,.ui-frame::after{content:"";position:absolute;top:0;bottom:0;width:1px;background:var(--line,#e5e7eb);pointer-events:none}
.ui-frame::before{left:0}.ui-frame::after{right:0}
.ui-rule{border-top:1px solid var(--line,#e5e7eb)}
.ui-dark{--bg:#0e0b0a;--bg-alt:#181514;--ink:#fff;--muted:#a8a29e;--line:#2a2523;background:var(--bg);color:var(--ink)}
.ui-mono{font-family:var(--mono,ui-monospace,"SF Mono",Menlo,Consolas,monospace);text-transform:uppercase;letter-spacing:.02em;font-size:.78rem}
.ui-tag{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line,#e5e7eb);border-radius:6px;padding:4px 10px;background:var(--bg,#fff)}
.ui-chat{display:flex;flex-direction:column;padding:16px;min-height:200px}
@media (max-width:700px){.ui-app{grid-template-columns:1fr}.ui-sidebar{display:none}}`;

export const KIT_IDS = KIT.map((k) => k.id);
export const kitCatalog = () => KIT.map((k) => `- ${k.id}: ${k.use}.`).join("\n");

/** Resolves the planner's picks (unknown names dropped; the UI blocks come with any pick). */
export function pickKit(ids: unknown): KitModule[] {
  const want = new Set((Array.isArray(ids) ? ids : []).map((x) => String(x).toLowerCase().trim()).filter((x) => KIT_IDS.includes(x)));
  if (want.has("stagger")) want.add("reveal");
  return KIT.filter((k) => want.has(k.id));
}

/** The two files written into the draft, and the tags that load them. Returns nothing when no module was chosen. */
export function buildKit(mods: KitModule[]): { files: DraftFile[]; head: string; body: string; doc: string } {
  if (!mods.length) return { files: [], head: "", body: "", doc: "" };
  const calls = mods.map((m) => `${m.id}()`).join(";");
  const js = `(function(){try{${BASE_JS}${mods.map((m) => m.js).join("")}${calls};d.documentElement.classList.add('js');}catch(e){}})();\n`;
  const css = [UI_CSS, ...mods.map((m) => m.css)].filter(Boolean).join("\n") + "\n";
  const doc = `MOTION KIT ALREADY LOADED (js/kit.js and css/kit.css; do not write these effects again in your own script). css/kit.css loads BEFORE css/style.css, so your own rules win. The kit's CSS reads these custom properties: define ALL of them in :root of css/style.css: --bg (the surface of windows and panels, usually white), --bg-alt (a quiet panel tint), --ink (text), --muted (secondary text), --line (hairlines), --accent, --on-accent (text on the accent), --radius, and --mono (a monospace font stack, used by .ui-mono). Drive the modules with data attributes in plain HTML:\n${mods.map((m) => `- ${m.id}: ${m.doc}`).join("\n")}\nProduct mockups are built from page elements, not pictures: .ui-window (with .ui-window-bar), .ui-app with .ui-sidebar and .ui-main, .ui-phone, .ui-row, .ui-chip, .ui-dot (.is-accent, .is-ink), .ui-kpi, .ui-float, .ui-sample. Their words and numbers come from the client's own product; any sample figure is marked with a small .ui-sample note "Sample data".`;
  return { files: [{ path: "js/kit.js", content: js }, { path: "css/kit.css", content: css }], head: `<link rel="stylesheet" href="css/kit.css">`, body: `<script src="js/kit.js"></script>`, doc };
}

/** Puts the kit's and the libraries' stylesheet links BEFORE the site's own stylesheet link, so the site's rules win over the kit's defaults. */
export function placeKitHead(head: string, kitHead: string): string {
  if (!kitHead) return head;
  const at = Math.max(head.indexOf('href="css/style.css"'), head.indexOf("href='css/style.css'"));
  if (at < 0) return kitHead + "\n" + head;
  const start = head.lastIndexOf("<link", at);
  return start < 0 ? kitHead + "\n" + head : head.slice(0, start) + kitHead + "\n" + head.slice(start);
}

const TRIGGERS: Record<string, string> = { stagger: "data-stagger", scramble: "data-scramble", reveal: "data-reveal", stepper: "data-stepper", tabs: "data-tabs", filter: "data-filter-group", counters: "data-count", bars: "data-bar", marquee: "data-marquee", parallax: "data-parallax", header: "data-header", typing: "data-typing", flow: "data-flow", spark: "data-spark", dots: "data-dots", orbit: "data-orbit", ruler: "data-ruler", menu: "data-menu", art: "data-art" };

/** After the pages are assembled: ship only the kit modules the pages actually use (a module chosen in the plan but never used is dead JavaScript). */
export function pruneKit(files: DraftFile[]): { files: DraftFile[]; removed: string[] } {
  const js = files.find((f) => f.path === "js/kit.js"); const css = files.find((f) => f.path === "css/kit.css");
  if (!js || !css) return { files: [...files], removed: [] };
  const html = files.filter((f) => !f.b64 && /\.html?$/i.test(f.path)).map((f) => f.content).join("\n");
  const shipped = KIT.filter((k) => js.content.includes("function " + k.id + "("));
  const used = shipped.filter((k) => html.includes(TRIGGERS[k.id] ?? "\u0000") || (k.id === "reveal" && html.includes("data-stagger")));
  const removed = shipped.filter((k) => !used.includes(k)).map((k) => k.id);
  if (!removed.length) return { files: [...files], removed: [] };
  const stripTag = (h: string, tag: string) => h.split(tag).join("");
  const uiOnly = !used.length && html.includes("ui-");
  const rebuilt = used.length ? buildKit(used).files : [];
  const dropScript = !used.length, dropLink = !used.length && !uiOnly;   // the script tag goes when no module is left; the stylesheet tag goes when no block is used either
  const tidy = (h: string) => { let c = h; if (dropScript) c = stripTag(stripTag(c, '<script src="js/kit.js"></script>\n'), '<script src="js/kit.js"></script>'); if (dropLink) c = stripTag(stripTag(c, '<link rel="stylesheet" href="css/kit.css">\n'), '<link rel="stylesheet" href="css/kit.css">'); return c; };
  const next = files.filter((f) => f.path !== "js/kit.js" && f.path !== "css/kit.css").map((f) => (f.b64 || !/\.html?$/i.test(f.path) ? f : { ...f, content: tidy(f.content) }));
  if (used.length) next.push(...rebuilt);
  else if (uiOnly) next.push({ path: "css/kit.css", content: UI_CSS + "\n" });
  return { files: next, removed };
}
