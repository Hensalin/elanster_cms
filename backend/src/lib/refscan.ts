import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertPublicUrl } from "./netguard";
import { openBrowser } from "./rendercheck";

/* Reads a LIVE reference the way a designer does: in a real browser that runs the page, not from its raw HTML (which for a builder site such as Framer looks nearly empty: a
   static reader saw one "hero" and a 12px body text on a page with ten sections). It measures the fonts really used (and finds the mono uppercase label style), the sections in order
   with their backgrounds (the light and dark rhythm), canvases and video, what a hover does, and which parts of the page are moving at each scroll position. Where something moves
   it takes more frames, so the AI can SEE an animation (a chat typing, a graph running), not just be told a number. Everything is measured or marked "not observed"; none of the
   reference's words is returned (only structure), and the pictures are only handed to the AI to look at, never stored or put on a site. */

export type ScanShot = { type: "image/jpeg"; b64: string; label: string };
export type MotionRow = { pct: number; moving: number; canvases: number; running: number };
export type ScanResult = { available: boolean; shots: ScanShot[]; facts: string; error?: string; /** the measurements behind the facts, for comparing two pages */ scan?: Scan; motionRows?: MotionRow[] };
type Fam = { family: string; count: number; upper: number; size: string; weight: string; tracking: string };
type Block = { y: number; h: number; bg: string; dark: boolean; headings: number; buttons: number; images: number; svgs: number; canvases: number; videos: number; cols: number; sticky: number };
export type Scan = { styled: number; anim: number; trans: number; pictures: number; videos: number; families: Fam[]; h1?: { size: string; weight: string; tracking: string; family: string }; body?: { size: string; family: string }; blocks: Block[]; canvases: { y: number; w: number; h: number }[]; height: number; sticky: number; fixed: number };

const SCAN = `(function(){
function cs(e){return getComputedStyle(e);}
function bgOf(e){var x=e;for(var i=0;i<14&&x;i++){var c=cs(x).backgroundColor;if(c&&c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c;x=x.parentElement;}return 'rgb(255, 255, 255)';}
function lum(c){var m=c.match(/[0-9.]+/g);if(!m||m.length<3)return 1;return (0.2126*(+m[0])+0.7152*(+m[1])+0.0722*(+m[2]))/255;}
function hex(c){var m=c.match(/[0-9.]+/g);if(!m||m.length<3)return c;function h(n){n=Math.round(+n);return (n<16?'0':'')+n.toString(16);}return '#'+h(m[0])+h(m[1])+h(m[2]);}
var out={families:[],blocks:[],canvases:[],height:document.documentElement.scrollHeight,sticky:0,fixed:0,styled:0,anim:0,trans:0,pictures:document.querySelectorAll('img,picture').length,videos:document.querySelectorAll('video').length};
var fam={},lfam={},all=document.querySelectorAll('body *'),texts=0;
for(var i=0;i<all.length&&i<5000;i++){var e=all[i],s=cs(e);if(s.position==='sticky')out.sticky++;if(s.position==='fixed')out.fixed++;if(s.animationName&&s.animationName!=='none')out.anim++;if(s.transitionDuration&&s.transitionDuration!=='0s')out.trans++;var sa=e.getAttribute('style');if(sa&&/transform|opacity|will-change/.test(sa))out.styled++;
 var own='';for(var k=0;k<e.childNodes.length;k++){if(e.childNodes[k].nodeType===3)own+=e.childNodes[k].nodeValue;}
 if(own.trim().length<2)continue;if(own.trim().length>=50){var lk=cs(e).fontFamily.split(',')[0].replace(/["']/g,'')+'|'+cs(e).fontSize;lfam[lk]=(lfam[lk]||0)+1;}var r=e.getBoundingClientRect();if(r.width<2||r.height<2||s.visibility==='hidden'||s.display==='none')continue;texts++;
 var f=s.fontFamily.split(',')[0].replace(/["']/g,'').trim(),key=f+'|'+s.fontSize+'|'+s.fontWeight+'|'+s.letterSpacing;var x=fam[key];
 if(!x){x=fam[key]={family:f,count:0,upper:0,size:s.fontSize,weight:s.fontWeight,tracking:s.letterSpacing};}x.count++;if(s.textTransform==='uppercase')x.upper++;}
var list=[];for(var q in fam)list.push(fam[q]);list.sort(function(a,b){return b.count-a.count;});out.families=list.slice(0,8);
var h1=document.querySelector('h1');if(h1){var hs=cs(h1);out.h1={size:hs.fontSize,weight:hs.fontWeight,tracking:hs.letterSpacing,family:hs.fontFamily.split(',')[0].replace(/["']/g,'')};}
var bk=null,bc=0;for(var q2 in lfam){if(lfam[q2]>bc){bc=lfam[q2];bk=q2;}}if(bk){var pr=bk.split('|');out.body={family:pr[0],size:pr[1]};}
var cand=[];for(var j=0;j<all.length&&j<6000;j++){var el=all[j],r2=el.getBoundingClientRect();if(r2.width>=innerWidth*0.85&&r2.height>=220&&r2.height<=1500)cand.push({el:el,top:r2.top+scrollY,h:r2.height});}
cand.sort(function(a,b){return a.top-b.top||b.h-a.h;});var chosen=[];
for(var c=0;c<cand.length;c++){var cc=cand[c],clash=false;for(var d=0;d<chosen.length;d++){var o=chosen[d],ov=Math.min(o.top+o.h,cc.top+cc.h)-Math.max(o.top,cc.top);if(ov>0.5*Math.min(o.h,cc.h)){clash=true;break;}}if(!clash)chosen.push(cc);}
chosen.sort(function(a,b){return a.top-b.top;});
for(var n=0;n<chosen.length&&n<24;n++){var b=chosen[n],el2=b.el,bg=bgOf(el2),st=0,cols=1;var kids=el2.querySelectorAll('*');for(var z=0;z<kids.length&&z<800;z++){if(cs(kids[z]).position==='sticky')st++;}
 var ws=[].slice.call(el2.children).map(function(k){return Math.round(k.getBoundingClientRect().width);}).filter(function(w){return w>40;});if(ws.length>1)cols=ws.length;
 out.blocks.push({y:Math.round(b.top),h:Math.round(b.h),bg:hex(bg),dark:lum(bg)<0.35,headings:el2.querySelectorAll('h1,h2,h3').length,buttons:el2.querySelectorAll('button,a[role=button],[class*=button],[class*=btn]').length,images:el2.querySelectorAll('img,picture').length,svgs:el2.querySelectorAll('svg').length,canvases:el2.querySelectorAll('canvas').length,videos:el2.querySelectorAll('video').length,cols:cols,sticky:st});}
out.styled+=document.querySelectorAll('[data-reveal],[data-aos],[data-animate],[data-framer-appear-id],[class*="reveal"]').length;var cv=document.querySelectorAll('canvas');for(var v=0;v<cv.length&&v<24;v++){var cr=cv[v].getBoundingClientRect();if(cr.width>60&&cr.height>60)out.canvases.push({y:Math.round(cr.top+scrollY),w:Math.round(cr.width),h:Math.round(cr.height)});}
return out;})()`;

const SAMPLE = `(function(){var r=[],all=document.querySelectorAll('body *');for(var i=0;i<all.length&&r.length<400;i++){var e=all[i],b=e.getBoundingClientRect();if(b.bottom<0||b.top>innerHeight||b.width<4||b.height<4)continue;var s=getComputedStyle(e);r.push(s.transform+'|'+s.opacity);}
var cv=0,c=document.querySelectorAll('canvas');for(var k=0;k<c.length;k++){var cb=c[k].getBoundingClientRect();if(cb.bottom>0&&cb.top<innerHeight&&cb.width>60)cv++;}
return {sig:r,canvases:cv,running:document.getAnimations?document.getAnimations().length:0};})()`;

const HOVER_MARK = `(function(){var out=[],els=[].slice.call(document.querySelectorAll('button,a')).filter(function(e){var b=e.getBoundingClientRect();return b.width>50&&b.height>24&&b.top>=0&&b.top<innerHeight&&getComputedStyle(e).visibility!=='hidden';}).slice(0,4);
els.forEach(function(e,i){e.setAttribute('data-scan-hover',String(i));var s=getComputedStyle(e),b=e.getBoundingClientRect();out.push({i:i,x:b.left+b.width/2,y:b.top+b.height/2,bg:s.backgroundColor,color:s.color,tf:s.transform,sh:s.boxShadow,op:s.opacity,bd:s.borderColor});});return out;})()`;
const HOVER_READ = (i: number) => `(function(){var e=document.querySelector('[data-scan-hover="${i}"]');if(!e)return null;var s=getComputedStyle(e);return {bg:s.backgroundColor,color:s.color,tf:s.transform,sh:s.boxShadow,op:s.opacity,bd:s.borderColor};})()`;

const hexOf = (c: string) => { const m = c.match(/[0-9.]+/g); if (!m || m.length < 3) return c; const h = (n: string) => Math.round(+n).toString(16).padStart(2, "0"); return `#${h(m[0])}${h(m[1])}${h(m[2])}`; };

export function scanFacts(s: Scan, hovers: string[], motion: string[]): string {
  const L: string[] = [];
  const mono = s.families.filter((f) => /mono|code|courier|consolas/i.test(f.family) || (f.upper / f.count > 0.6 && f.count > 3));
  const fam = s.families.slice(0, 5).map((f) => `${f.family} ${f.size}/${f.weight}${f.tracking !== "normal" ? ` tracking ${f.tracking}` : ""}${f.upper / f.count > 0.6 ? " UPPERCASE" : ""} (${f.count} text elements)`).join("; ");
  L.push(`FONTS measured in a real browser (most used first): ${fam}.${s.h1 ? ` The main heading is ${s.h1.family} ${s.h1.size}, weight ${s.h1.weight}, tracking ${s.h1.tracking}.` : ""}${s.body ? ` Paragraph text is ${s.body.family} ${s.body.size}.` : ""}${mono.length ? ` A second, monospace or uppercase label style is used for ${mono.map((f) => `${f.family} ${f.size}${f.upper / f.count > 0.6 ? " uppercase" : ""}`).join(", ")} (small labels, buttons, tags): reproduce it.` : ""}`);
  if (s.blocks.length) {
    L.push(`SECTIONS measured in order, top to bottom (structure only; the page is ${s.height}px tall, ${s.sticky} sticky and ${s.fixed} fixed parts): ` + s.blocks.map((b, i) => `${i + 1}. at ${b.y}px, ${b.h}px tall, ${b.dark ? "DARK" : "light"} ground ${b.bg}, ${b.headings} heading(s), ${b.buttons} button(s)${b.images ? `, ${b.images} picture(s)` : ""}${b.svgs ? `, ${b.svgs} drawing(s)` : ""}${b.canvases ? `, ${b.canvases} canvas(es)` : ""}${b.videos ? `, ${b.videos} video(s)` : ""}${b.cols > 1 ? `, ${b.cols} columns` : ""}${b.sticky ? ", a sticky part" : ""}`).join("; ") + `. Light and dark rhythm: ${s.blocks.map((b) => (b.dark ? "dark" : "light")).join(" / ")}.`);
  } else L.push("SECTIONS: could not be measured (not observed).");
  if (s.canvases.length) L.push(`CANVASES: ${s.canvases.length} drawn surfaces (${s.canvases.slice(0, 6).map((c) => `${c.w}x${c.h} at ${c.y}px`).join(", ")}): script-drawn or WebGL art or product animation. Recreate the look with the kit's art module, not with a library.`);
  if (hovers.length) L.push(`HOVER measured: ${hovers.join("; ")}.`);
  if (motion.length) L.push(`MOTION at each scroll position (measured by sampling the page twice 0.7 s apart; extra frames were taken where something moves): ${motion.join("; ")}.`);
  L.push("Anything not listed above was not observed.");
  return L.join("\n");
}

/** Opens a live public https page and returns pictures (top, down the page, extra frames where something moves, a phone view) plus measured facts. */
export async function scanReference(url: string, o: { allowLocal?: boolean; maxShots?: number; stops?: number } = {}): Promise<ScanResult> {
  try { const u = new URL(url); if (!o.allowLocal) { if (u.protocol !== "https:") return { available: true, shots: [], facts: "", error: "Only https pages can be opened." }; await assertPublicUrl(u, true); } }
  catch (e) { return { available: true, shots: [], facts: "", error: (e as Error).message }; }
  const dir = await mkdtemp(join(tmpdir(), "elanstercms-scan-")); await mkdir(join(dir, "p"), { recursive: true });
  const b = await openBrowser(join(dir, "p"), true);
  if (!b) { await rm(dir, { recursive: true, force: true }).catch(() => {}); return { available: false, shots: [], facts: "" }; }
  const shots: ScanShot[] = []; const cap = o.maxShots ?? 14; const hovers: string[] = []; const motion: string[] = []; const motionRows: MotionRow[] = [];
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  try {
    const { cdp, sessionId } = b;
    const evalv = async <T>(expression: string): Promise<T | undefined> => ((await cdp.send("Runtime.evaluate", { expression, returnByValue: true }, sessionId)) as { result?: { value?: T } }).result?.value;
    const open = async (w: number, h: number) => {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }, sessionId);
      const loaded = new Promise<void>((r) => { const off = cdp.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, 20_000); });
      await cdp.send("Page.navigate", { url }, sessionId); await loaded; await wait(2500);
    };
    const shot = async (label: string, force = false) => { if (shots.length >= cap && !force) return; const s = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 70, fromSurface: true, captureBeyondViewport: false }, sessionId) as { data?: string }; if (s.data) shots.push({ type: "image/jpeg", b64: s.data, label }); };
    await open(1440, 900);
    const scan = await evalv<Scan>(SCAN);
    // hover: what a button or link does under the pointer
    const marks = (await evalv<{ i: number; x: number; y: number; bg: string; color: string; tf: string; sh: string; op: string; bd: string }[]>(HOVER_MARK)) ?? [];
    for (const m of marks) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: m.x, y: m.y }, sessionId); await wait(450);
      const a = await evalv<{ bg: string; color: string; tf: string; sh: string; op: string; bd: string }>(HOVER_READ(m.i));
      if (a) { const ch: string[] = []; if (a.bg !== m.bg) ch.push(`background ${hexOf(m.bg)} to ${hexOf(a.bg)}`); if (a.color !== m.color) ch.push(`text ${hexOf(m.color)} to ${hexOf(a.color)}`); if (a.tf !== m.tf) ch.push("it moves or scales"); if (a.sh !== m.sh) ch.push("its shadow changes"); if (a.op !== m.op) ch.push(`opacity ${m.op} to ${a.op}`); if (a.bd !== m.bd) ch.push("its border changes"); hovers.push(`control ${m.i + 1}: ${ch.length ? ch.join(", ") : "no change"}`); }
    }
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 }, sessionId);
    const height = scan?.height ?? 900; const stops = Math.min(o.stops ?? 7, Math.max(1, Math.ceil(height / 900) - 1));
    await shot("desktop, top of the page");
    let extras = Math.max(0, cap - (stops + 2));   // frames beyond one per stop, the top and the phone view: spent only where something really moves
    for (let i = 0; i <= stops; i++) {
      const y = i === 0 ? 0 : Math.round(((height - 900) * i) / stops);
      if (i > 0) { await evalv(`window.scrollTo(0, ${y})`); await wait(1000); await shot(`desktop, scrolled to ${Math.round((y / Math.max(1, height - 900)) * 100)}% of the page`); }
      const s1 = await evalv<{ sig: string[]; canvases: number; running: number }>(SAMPLE); await wait(700); const s2 = await evalv<{ sig: string[]; canvases: number; running: number }>(SAMPLE);
      if (s1 && s2) {
        const moving = s1.sig.reduce((n, v, k) => n + (s2.sig[k] !== undefined && s2.sig[k] !== v ? 1 : 0), 0);
        motionRows.push({ pct: Math.round((y / Math.max(1, height - 900)) * 100), moving, canvases: s2.canvases, running: s2.running });
        const note = `${Math.round((y / Math.max(1, height - 900)) * 100)}%: ${moving} elements moving, ${s2.canvases} canvas(es) in view, ${s2.running} animations running`;
        if (moving >= 3 && extras >= 2) {
          extras -= 2; motion.push(note + " (extra frames taken)");
          await shot(`desktop, the same view 0.7 s later (something moves here)`, true); await wait(800); await shot(`desktop, the same view 1.5 s later (something moves here)`, true);
        } else motion.push(note);
      }
    }
    await open(390, 844); await shot("phone, top of the page", true);
    return { available: true, shots, facts: scan ? scanFacts(scan, hovers, motion) : "", scan, motionRows };
  } catch (e) { return { available: true, shots, facts: "", error: (e as Error).message }; }
  finally { await b.close(); await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

/** Which of the reference's pictures to show a call that can only take a few: the top of the page, one from the middle, the last, and the phone view; the repeated frames of one moving view are left out. */
export function pickReferenceShots<T>(shots: T[], labels: string[], n: number): T[] {
  const idx = labels.map((_, i) => i); const desktop = idx.filter((i) => !/later|phone/.test(labels[i] ?? ""));
  const pick = [...new Set([desktop[0], desktop[Math.floor(desktop.length / 2)], desktop[desktop.length - 1]])].filter((i): i is number => i !== undefined);
  const phone = idx.find((i) => /phone/.test(labels[i] ?? ""));
  if (phone !== undefined) pick.push(phone);
  return pick.slice(0, n).map((i) => shots[i]).filter((x) => x !== undefined);
}
