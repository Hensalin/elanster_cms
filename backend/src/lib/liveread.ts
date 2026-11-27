import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBrowser } from "./rendercheck";
import { assertPublicUrl } from "./netguard";

/* Reads a page the way a visitor sees it: in a real browser, after its scripts have run. Many sites (React, Vue, Framer, Webflow with scripts) send an almost empty
   page and build their words in the browser, so a plain download finds only the title (measured on everytongue.bckofiz.com: "Every Tongue" and nothing else).
   The page is scrolled to the bottom so lazy parts load, and closed accordions (FAQ answers) are opened once, so their answers are read too. Public https
   addresses only. Returns null when no browser is installed. */

export type LiveText = { url: string; title: string; text: string; links: { text: string; href: string }[] };

const READ = `(async function(){
  var wait=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
  var h=document.documentElement.scrollHeight;for(var y=0;y<h&&y<60000;y+=700){window.scrollTo(0,y);await wait(120);h=document.documentElement.scrollHeight}
  window.scrollTo(0,0);await wait(300);
  var answers=[];var qs=[].slice.call(document.querySelectorAll('button[aria-expanded="false"],summary,button')).filter(function(b,i,a){var t=(b.innerText||'').trim();return a.indexOf(b)===i&&(b.getAttribute('aria-expanded')==='false'||b.tagName==='SUMMARY'||/\\?$/.test(t))}).slice(0,30);
  for(var i=0;i<qs.length;i++){var q=qs[i];var label=(q.innerText||'').replace(/\\s+/g,' ').trim();if(!label||label.length>200)continue;var before=document.body.innerText;try{q.click()}catch(e){continue}await wait(600);var after=document.body.innerText;
    if(after.length>before.length){var at=after.indexOf(label);var extra=at>-1?after.slice(at+label.length,at+label.length+(after.length-before.length)+40).replace(/\\s+/g,' ').trim():'';if(extra)answers.push('Q: '+label+'\\nA: '+extra)}
    try{q.click()}catch(e){}await wait(80)}
  var cs=function(e){return e?getComputedStyle(e):null};var h1=cs(document.querySelector('h1')),bd=cs(document.body),btns=[].slice.call(document.querySelectorAll('a,button')),bt=cs(btns.find(function(x){return getComputedStyle(x).backgroundImage.indexOf('gradient')>-1})||btns.find(function(x){var c=getComputedStyle(x);return c.backgroundColor!=='rgba(0, 0, 0, 0)'&&c.backgroundColor!=='rgb(255, 255, 255)'})),grad=[].slice.call(document.querySelectorAll('h1,h1 *,h2,h2 *')).find(function(x){var c=getComputedStyle(x);return (c.backgroundClip==='text'||c.webkitBackgroundClip==='text')&&c.backgroundImage.indexOf('gradient')>-1});
  var style='STYLE OF THIS WEBSITE (measured): headings '+(h1?h1.fontFamily+' '+h1.fontWeight:'?')+'; body text '+(bd?bd.fontFamily:'?')+'; page background '+(bd?bd.backgroundColor:'?')+'; text colour '+(bd?bd.color:'?')+(bt?'; main button '+(bt.backgroundImage!=='none'?bt.backgroundImage.slice(0,160):bt.backgroundColor)+', text '+bt.color+', corner radius '+bt.borderRadius:'')+'; heading words with gradient fill: '+(grad?(grad.innerText||'').trim().slice(0,40)+' ('+getComputedStyle(grad).backgroundImage.slice(0,160)+')':'none')+'.';
  var links=[].slice.call(document.querySelectorAll('a[href]')).map(function(a){return {text:(a.innerText||a.getAttribute('aria-label')||'').replace(/\\s+/g,' ').trim().slice(0,60),href:a.href}}).filter(function(l){return l.text});
  return {title:document.title,text:style+(answers.length?'\\n\\nANSWERS THAT OPEN ON CLICK (FAQ):\\n'+answers.join('\\n\\n'):'')+'\\n\\nTHE PAGE AS SHOWN:\\n'+document.body.innerText.slice(0,40000),links:links.slice(0,80)};
})()`;

export async function readLive(url: string, o: { allowLocal?: boolean; timeoutMs?: number } = {}): Promise<LiveText | null> {
  const u = new URL(url); if (!o.allowLocal) { if (u.protocol !== "https:") throw new Error("Only https pages can be read."); await assertPublicUrl(u, true); }
  const dir = await mkdtemp(join(tmpdir(), "elanstercms-read-")); const profile = join(dir, ".profile"); await mkdir(profile, { recursive: true });
  const b = await openBrowser(profile, true); if (!b) { await rm(dir, { recursive: true, force: true }).catch(() => {}); return null; }
  try {
    const { cdp, sessionId: s } = b;
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, s);
    const loaded = new Promise<void>((r) => { const off = cdp.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, o.timeoutMs ?? 25_000); });
    await cdp.send("Page.navigate", { url: u.toString() }, s); await loaded; await new Promise((r) => setTimeout(r, 2500));
    const r = await cdp.send("Runtime.evaluate", { expression: READ, awaitPromise: true, returnByValue: true, timeout: 60_000 }, s) as { result?: { value?: { title: string; text: string; links: { text: string; href: string }[] } } };
    const v = r.result?.value; if (!v) return { url: u.toString(), title: "", text: "", links: [] };
    return { url: u.toString(), title: v.title, text: v.text.replace(/\n{3,}/g, "\n\n").trim(), links: v.links };
  } finally { await b.close(); await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
