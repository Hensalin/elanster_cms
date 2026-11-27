import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import type { DraftFile } from "@/db/schema";
import { homePath, htmlPages } from "./pagemanager";
import type { Check } from "./sitecheck";
import { assertPublicUrl } from "./netguard";

/* The rendered check ("did it really look right?"): the draft is served from a temporary local address and opened in a
   real headless Chrome/Edge at phone, tablet and desktop widths through the browser's own DevTools protocol. A script runs
   inside each page and measures what CSS alone cannot: sideways scrolling, elements wider than the screen, pictures that
   failed to load, text whose computed colour has too little contrast with its real background, page errors and pages with
   almost no visible text. Screenshots are taken at the same widths. Nothing leaves the machine except the draft's own
   files, and external hosts are blocked, so a copied template cannot phone home. If no browser is installed (as on most
   hosting), the file checks still run and this says so. */

type Qa = {
  url: string; width: number; overflow: boolean; scrollWidth: number; wide: string[];
  brokenImages: string[]; contrast: { text: string; ratio: number; need: number; color: string; bg: string }[];
  errors: string[]; textLength: number; missingAlt: number;
};
export type RenderShot = { page: string; width: number; bytes: number; file?: string; dataUrl?: string };
export type RenderResult = { available: boolean; checks: Check[]; screenshots: RenderShot[]; error?: string; /** what was really executed, and what was not, so a report never claims a test that did not run */ ran?: string[]; notRun?: string[] };

const WIN = [
  process.env.CHROME_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];
const NIX = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge", "/snap/bin/chromium"];
const MAC = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"];
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".avif": "image/avif", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".mp4": "video/mp4", ".webm": "video/webm",
};

async function browserPath(): Promise<string | null> {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const b of process.platform === "win32" ? WIN : process.platform === "darwin" ? MAC : NIX) {
    if (!b) continue;
    try { await access(b, constants.F_OK); return b; } catch { /* try the next one */ }
  }
  return null;
}

function serve(root: string): Promise<{ server: Server; port: number }> {
  return new Promise((resolvePromise, reject) => {
    const server = createServer(async (req, res) => {
      try {
        const u = new URL(req.url || "/", "http://127.0.0.1");
        let path = decodeURIComponent(u.pathname);
        if (path.endsWith("/")) path += "index.html";
        if (!/\.[a-z0-9]+$/i.test(path)) path += ".html";
        const file = resolve(root, "." + path);
        if (file !== root && !file.startsWith(root + sep)) { res.statusCode = 403; res.end("Forbidden"); return; }
        const data = await readFile(/* turbopackIgnore: true */ file);
        res.setHeader("content-type", MIME[extname(file).toLowerCase()] || "application/octet-stream");
        res.setHeader("cache-control", "no-store");
        res.statusCode = 200;
        if (req.method === "HEAD") res.end(); else res.end(data);
      } catch { res.statusCode = 404; res.end("Not found"); }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolvePromise({ server, port: (server.address() as AddressInfo).port }));
  });
}

/** Captures page errors from before our own script runs, so a template's broken script is not missed. */
const ERROR_SCRIPT = `window.__qaErrors=[];(function(){try{var e=console.error;console.error=function(){try{window.__qaErrors.push(Array.prototype.map.call(arguments,String).join(" "))}catch(_){};e.apply(console,arguments)}}catch(_){}window.addEventListener("error",function(x){window.__qaErrors.push(String((x&&x.message)||(x&&x.error)||""))});window.addEventListener("unhandledrejection",function(x){window.__qaErrors.push("Promise: "+String(x&&x.reason))})})();`;

/** Runs inside the page. Kept as a plain source string so no build tool rewrites it into helpers the browser cannot see. */
const QA_EXPR = `(function(){
  var errs = window.__qaErrors || [];
  function nums(c){ var m = c && c.match(/[\\d.]+/g); return m ? m.map(Number) : null; }
  function parse(c){ var n = nums(c); return n && n.length >= 3 ? { r: n[0], g: n[1], b: n[2], a: n.length > 3 ? n[3] : 1 } : null; }
  function lum(c){ function f(v){ v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a,b){ var l1 = lum(a), l2 = lum(b); return (Math.max(l1,l2) + 0.05) / (Math.min(l1,l2) + 0.05); }
  function bg(start){ var el = start, steps = 0; while (el && steps++ < 24) { var cs = getComputedStyle(el); if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; var c = parse(cs.backgroundColor); if (c && c.a > 0.95) return c; el = el.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; }
  var out = { url: location.pathname, width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 1, scrollWidth: document.documentElement.scrollWidth, wide: [], brokenImages: [], contrast: [], errors: errs.slice(0,10), textLength: document.body && document.body.innerText ? document.body.innerText.trim().length : 0, missingAlt: 0 };
  var all = document.querySelectorAll('*');
  for (var i = 0; i < all.length; i++) { var el = all[i], r = el.getBoundingClientRect(); if (r.width > innerWidth + 2 && r.height > 2 && getComputedStyle(el).position !== 'fixed') { out.wide.push(el.tagName.toLowerCase() + '.' + String(el.className || '').slice(0,40)); if (out.wide.length >= 6) break; } }
  var imgs = document.querySelectorAll('img');
  for (var j = 0; j < imgs.length; j++) { var im = imgs[j]; if (im.complete && im.naturalWidth === 0) out.brokenImages.push(im.getAttribute('src') || ''); if (!im.getAttribute('alt')) out.missingAlt++; }
  var els = document.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,a,button,span,label,td,th,small,strong,em');
  for (var k = 0; k < els.length; k++) { var e = els[k], t = (e.innerText || '').trim(); if (!t || t.length > 220) continue; var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue; var er = e.getBoundingClientRect(); if (er.width < 2 || er.height < 2) continue; var fg = parse(cs.color); if (!fg || fg.a < 0.9) continue; var back = bg(e); if (!back) continue; var cr = ratio(fg,back), size = parseFloat(cs.fontSize) || 16, weight = parseInt(cs.fontWeight,10) || 400; var need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5; if (cr < need - 0.05) { out.contrast.push({ text: t.slice(0,60), ratio: Math.round(cr * 100) / 100, need: need, color: cs.color, bg: 'rgb(' + back.r + ',' + back.g + ',' + back.b + ')' }); if (out.contrast.length >= 12) break; } }
  return out;
})()`;

const INTERACT_EXPR = `(async function(){
  var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
  function vis(el){var r=el.getBoundingClientRect();var cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none';}
  var out={menu:{found:false},keyboard:{}};
  var sel='button[aria-controls],button[aria-expanded],[aria-label*="menu" i],.menu-toggle,.nav-toggle,.hamburger,.burger,.menu-btn,.navbar-toggler';
  var btns=[].slice.call(document.querySelectorAll(sel)).filter(vis);
  if(btns.length){
    var b=btns[0];out.menu.found=true;var tid=b.getAttribute('aria-controls');var tgt=tid?document.getElementById(tid):null;
    var state=function(){return JSON.stringify({e:b.getAttribute('aria-expanded'),s:tgt?(vis(tgt)&&getComputedStyle(tgt).opacity!=='0'):null,c:document.body.className+'|'+(tgt?tgt.className:'')+'|'+b.className});};
    var s0=state();b.click();await sleep(450);var s1=state();b.click();await sleep(450);var s2=state();
    out.menu.opened=s0!==s1;out.menu.closed=s2!==s1;out.menu.hasAria=b.hasAttribute('aria-expanded');
  }
  var foc=[].slice.call(document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')).filter(function(e){return vis(e)&&e.tabIndex>=0&&!e.disabled;});
  out.keyboard.focusable=foc.length;
  var first=document.querySelector('a[href]');out.keyboard.skipLink=!!(first&&/skip/i.test(first.textContent||'')&&/^#/.test(first.getAttribute('href')||''));
  var seen=0,tested=0;
  foc.slice(0,6).forEach(function(e){var c0=getComputedStyle(e);var a0=c0.outlineStyle+c0.outlineWidth+c0.boxShadow;e.focus();var c1=getComputedStyle(e);var a1=c1.outlineStyle+c1.outlineWidth+c1.boxShadow;tested++;if(a1!==a0||(c1.outlineStyle!=='none'&&parseFloat(c1.outlineWidth)>0))seen++;if(e.blur)e.blur();});
  out.keyboard.focusTested=tested;out.keyboard.focusVisible=seen;
  return out;
})()`;

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };
export class Cdp {
  private ws: WebSocket; private id = 0; private pending = new Map<number, Pending>(); private listeners = new Map<string, Set<(p: unknown, sessionId?: string) => void>>();
  private constructor(ws: WebSocket) { this.ws = ws; }
  static async open(url: string): Promise<Cdp> {
    const ws = new WebSocket(url); const c = new Cdp(ws);
    await new Promise<void>((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error("The browser's DevTools connection failed.")); });
    ws.onclose = () => { for (const [, p] of c.pending) p.reject(new Error("The browser closed.")); c.pending.clear(); };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message?: string }; method?: string; params?: unknown; sessionId?: string };
        if (msg.id && c.pending.has(msg.id)) { const p = c.pending.get(msg.id)!; c.pending.delete(msg.id); if (msg.error) p.reject(new Error(msg.error.message || "Browser command failed")); else p.resolve(msg.result); }
        else if (msg.method) for (const fn of c.listeners.get(msg.method) ?? []) fn(msg.params, msg.sessionId);
      } catch { /* a malformed message is ignored */ }
    };
    return c;
  }
  /** Every command has a time limit, and a closed connection fails what is still waiting: a browser that stopped answering must not freeze the caller forever
      (seen in a long agent run: one look at the site waited more than 10 minutes). */
  send(method: string, params: Record<string, unknown> = {}, sessionId?: string, timeoutMs = 60_000): Promise<unknown> {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      if (this.ws.readyState !== WebSocket.OPEN) { reject(new Error("The browser connection is closed.")); return; }
      const t = setTimeout(() => { if (this.pending.delete(id)) reject(new Error(`The browser did not answer ${method} in time.`)); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      try { this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); } catch (e) { this.pending.delete(id); clearTimeout(t); reject(e as Error); }
    });
  }
  on(method: string, fn: (p: unknown, sessionId?: string) => void): () => void {
    const set = this.listeners.get(method) ?? new Set(); set.add(fn); this.listeners.set(method, set);
    return () => { set.delete(fn); };
  }
  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

async function launch(bin: string, profile: string, allowNet = false): Promise<{ proc: ChildProcess; ws: string }> {
  const proc = spawn(bin, [
    "--headless", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-sync", "--disable-extensions", "--mute-audio", "--hide-scrollbars",
    "--force-device-scale-factor=1", ...(allowNet ? [] : ["--host-resolver-rules=MAP * 127.0.0.1"]), "--remote-debugging-port=0",
    `--user-data-dir=${profile}`, ...(process.env.RENDER_NO_SANDBOX === "1" ? ["--no-sandbox"] : []), "about:blank",
  ], { windowsHide: true });
  let err = "";
  const ws = await new Promise<string>((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error(`The browser did not start in time. ${err.slice(-300)}`)), 15_000);
    proc.stderr?.on("data", (d) => {
      err += d.toString();
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(err);
      if (m) { clearTimeout(timer); resolvePromise(m[1]); }
    });
    proc.on("error", (e) => { clearTimeout(timer); reject(e); });
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error(`The browser exited (${code}). ${err.slice(-300)}`)); });
  });
  return { proc, ws };
}

const label = (q: Qa) => `${q.url.replace(/^\//, "") || "home"} at ${q.width}px`;
const list = (a: string[], n = 3) => a.slice(0, n).join("; ") + (a.length > n ? ` (+${a.length - n} more)` : "");
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Open the draft in a real browser. `deep` also checks up to four other pages; `shots` returns phone/tablet/desktop screenshots as data URLs. */
export async function renderCheck(files: DraftFile[], o: { id?: string; deep?: boolean; shots?: boolean; timeoutMs?: number } = {}): Promise<RenderResult> {
  const checks: Check[] = []; const screenshots: RenderShot[] = [];
  const bin = await browserPath();
  if (!bin) {
    checks.push({ id: "render", group: "Rendered", status: "warn", label: "Rendered check", detail: "No Chrome or Edge was found on this server, so the pages could not be opened in a real browser. The file checks still ran; run this on a computer with Chrome or Edge to see phone/tablet/desktop screenshots." });
    return { available: false, checks, screenshots };
  }
  const pages = htmlPages(files).map((f) => f.path);
  if (!pages.length) {
    checks.push({ id: "render", group: "Rendered", status: "fail", label: "Rendered check", detail: "There are no HTML pages to open." });
    return { available: true, checks, screenshots };
  }
  const home = homePath(files) || pages[0];
  const dir = await mkdtemp(join(tmpdir(), "elanstercms-render-"));
  const profile = join(dir, ".profile");
  let server: Server | null = null; let browser: ChildProcess | null = null; let cdp: Cdp | null = null;
  try {
    await mkdir(profile, { recursive: true });
    for (const f of files) {
      // A draft path must never escape the temporary folder we made for this check.
      const p = resolve(dir, "./" + f.path.replace(/^\/+/, ""));
      if (p !== dir && !p.startsWith(dir + sep)) continue;
      await mkdir(dirname(p), { recursive: true });
      const raw = f.b64 ? Buffer.from(f.content, "base64").toString("utf8") : f.content;
      // probeSite already fails a missing phone-scaling tag. Add it here only so the browser measures the design at the
      // width we asked for instead of the 980px desktop layout a phone uses for pages without it.
      const content = /\.html?$/i.test(f.path) && !/<meta[^>]+name=["']viewport["']/i.test(raw)
        ? /<head\b[^>]*>/i.test(raw)
          ? raw.replace(/<head\b[^>]*>/i, (m) => `${m}<meta name="viewport" content="width=device-width, initial-scale=1">`)
          : `<meta name="viewport" content="width=device-width, initial-scale=1">${raw}`
        : raw;
      await writeFile(p, content);
    }
    const s = await serve(dir); server = s.server;
    const base = `http://127.0.0.1:${s.port}`;
    const launched = await launch(bin, profile); browser = launched.proc; cdp = await Cdp.open(launched.ws);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" }) as { targetId: string };
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true }) as { sessionId: string };
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: ERROR_SCRIPT }, sessionId);

    let runtimeErrors: string[] = [];
    cdp.on("Runtime.exceptionThrown", (p) => { const d = (p as { exceptionDetails?: { text?: string; exception?: { description?: string } } }).exceptionDetails; if (d) runtimeErrors.push(d.exception?.description || d.text || "Uncaught error"); });
    cdp.on("Runtime.consoleAPICalled", (p) => { const c = p as { type?: string; args?: { value?: unknown; description?: string }[] }; if (c.type === "error") runtimeErrors.push((c.args ?? []).map((a) => String(a.value ?? a.description ?? "")).join(" ")); });

    const timeout = o.timeoutMs ?? 20_000;
    const widthHeight = (width: number) => width === 320 ? 640 : width === 390 ? 844 : width === 768 || width === 1024 ? 1024 : 900;
    const jobs: { page: string; width: number }[] = [320, 390, 768, 1024, 1440].map((width) => ({ page: home, width }));
    if (o.deep) for (const page of pages.filter((p) => p !== home).slice(0, 4)) for (const width of [390, 1440]) jobs.push({ page, width });

    const qa: Qa[] = []; let firstError = "";
    for (const job of jobs) {
      runtimeErrors = [];
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: job.width, height: widthHeight(job.width), deviceScaleFactor: 1, mobile: false }, sessionId);
      const loaded = new Promise<void>((resolvePromise) => {
        const off = cdp!.on("Page.loadEventFired", () => { off(); resolvePromise(); });
        setTimeout(() => { off(); resolvePromise(); }, timeout);
      });
      const nav = await cdp.send("Page.navigate", { url: `${base}/${job.page.replace(/^\/+/, "")}` }, sessionId) as { errorText?: string };
      if (nav?.errorText) firstError = firstError || nav.errorText;
      await loaded;
      await wait(1100);
      const res = await cdp.send("Runtime.evaluate", { expression: QA_EXPR, returnByValue: true, awaitPromise: true }, sessionId) as { result?: { value?: Qa }; exceptionDetails?: { text?: string; exception?: { description?: string; value?: unknown } } };
      const q = res.result?.value;
      if (q) {
        if (runtimeErrors.length) q.errors = [...new Set([...q.errors, ...runtimeErrors])].slice(0, 10);
        qa.push(q);
      } else if (!firstError) firstError = res.exceptionDetails?.exception?.description || res.exceptionDetails?.text || "The page could not be measured.";
    }

    // Interaction probe at phone width: does the mobile menu open and close, can the keyboard reach controls and see where it is
    type Probe = { menu: { found: boolean; opened?: boolean; closed?: boolean; hasAria?: boolean }; keyboard: { focusable?: number; skipLink?: boolean; focusTested?: number; focusVisible?: number } };
    let probe = null as Probe | null;
    try {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
      await cdp.send("Page.navigate", { url: `${base}/${home.replace(/^\/+/, "")}` }, sessionId);
      await wait(1300);
      const pr = await cdp.send("Runtime.evaluate", { expression: INTERACT_EXPR, returnByValue: true, awaitPromise: true }, sessionId) as { result?: { value?: Probe } };
      probe = pr.result?.value ?? null;
    } catch { probe = null; }

    // Screenshots of the home page at the three widths, for a human to compare with the reference.
    let shotDir = "";
    try { shotDir = process.env.RENDER_DIR || join(process.cwd(), "..", "reports", "render"); await mkdir(shotDir, { recursive: true }); } catch { shotDir = ""; }
    for (const width of [390, 768, 1440]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: widthHeight(width), deviceScaleFactor: 1, mobile: false }, sessionId);
      const nav = await cdp.send("Page.navigate", { url: `${base}/${home.replace(/^\/+/, "")}` }, sessionId) as { errorText?: string };
      if (nav?.errorText) firstError = firstError || nav.errorText;
      await wait(1300);
      const shot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false }, sessionId) as { data?: string };
      if (!shot.data) continue;
      const buf = Buffer.from(shot.data, "base64");
      let file: string | undefined;
      if (shotDir) {
        file = join(shotDir, `${(o.id || "draft").replace(/[^a-z0-9-]+/gi, "-")}-${home.replace(/[^a-z0-9]+/gi, "-")}-${width}.png`);
        await writeFile(file, buf).catch(() => { file = undefined; });
      }
      screenshots.push({ page: home, width, bytes: buf.length, file, dataUrl: o.shots ? `data:image/png;base64,${buf.toString("base64")}` : undefined });
    }

    if (!qa.length) {
      checks.push({ id: "render", group: "Rendered", status: "fail", label: "Rendered check", detail: `The browser opened no page successfully. ${firstError || "Check that Chrome or Edge can start on this machine."}` });
      return { available: true, checks, screenshots, error: firstError || undefined };
    }
    const overflow = qa.filter((q) => q.overflow);
    checks.push({ id: "render-overflow", group: "Rendered", status: overflow.length ? "fail" : "ok", label: "No sideways scrolling",
      detail: overflow.length ? `${list(overflow.map((q) => `${label(q)} (page is ${q.scrollWidth}px wide${q.wide.length ? `; widest: ${list(q.wide, 2)}` : ""})`))} — a visitor would have to scroll sideways on a phone.` : `Every checked page fits the screen at ${[...new Set(qa.map((q) => q.width))].join(", ")}px.` });
    const contrast = qa.flatMap((q) => q.contrast.map((c) => ({ ...c, q })));
    checks.push({ id: "render-contrast", group: "Rendered", status: contrast.length ? "warn" : "ok", label: "Readable text",
      detail: contrast.length ? `${list(contrast.map((c) => `${label(c.q)}: “${c.text}” is ${c.ratio}:1 (needs ${c.need}:1)`))}. Change the text or the surface colour.` : "No text measured below the readable contrast at any checked width." });
    const broken = qa.flatMap((q) => q.brokenImages.map((src) => ({ src, q })));
    checks.push({ id: "render-images", group: "Rendered", status: broken.length ? "warn" : "ok", label: "Pictures load",
      detail: broken.length ? `${list(broken.map((b) => `${label(b.q)}: ${b.src || "(no address)"}`))}. A picture that fails in the browser is usually a wrong path or a blocked host.` : "Every picture loaded in the browser." });
    const errors = qa.flatMap((q) => q.errors.filter(Boolean).map((e) => ({ e, q })));
    checks.push({ id: "render-errors", group: "Rendered", status: errors.length ? "warn" : "ok", label: "Scripts run without errors",
      detail: errors.length ? `${list(errors.map((x) => `${label(x.q)}: ${x.e}`))}. A blocked external script or a copied template script is the usual cause.` : "No page errors or console errors were reported." });
    const blank = qa.filter((q) => q.textLength < 80);
    checks.push({ id: "render-blank", group: "Rendered", status: blank.length ? "warn" : "ok", label: "Pages have visible content",
      detail: blank.length ? `${list(blank.map((q) => `${label(q)} has only ${q.textLength} characters of visible text`))}. A blank section or a page that failed to render looks like this.` : "Every checked page has real visible text." });
    const alt = qa.reduce((n, q) => n + q.missingAlt, 0);
    if (alt) checks.push({ id: "render-alt", group: "Rendered", status: "warn", label: "Picture descriptions", detail: `${alt} picture(s) have no alt text. Add a short description so search engines and screen readers can use them.` });
    checks.push({ id: "render-shots", group: "Rendered", status: screenshots.length ? "ok" : "warn", label: "Screenshots", detail: screenshots.length ? `${screenshots.length} screenshot(s) saved at ${screenshots.map((s) => `${s.width}px`).join(", ")}.` : "Screenshots could not be saved on this server, but the measurements above still ran." });
    const ran = [`layout at ${[...new Set(qa.map((q) => q.width))].join(", ")}px`, "sideways scrolling", "text contrast", "pictures loading", "console and page errors", "visible text"];
    if (probe) {
      ran.push("mobile menu open and close", "keyboard focus");
      if (!probe.menu.found) checks.push({ id: "render-menu", group: "Rendered", status: "warn", label: "Mobile menu", detail: "No menu button was found at 390px. That is fine only if every link fits on a phone without one." });
      else checks.push({ id: "render-menu", group: "Rendered", status: probe.menu.opened && probe.menu.closed ? "ok" : "fail", label: "Mobile menu opens and closes", detail: probe.menu.opened && probe.menu.closed ? `The menu button opens and closes the menu${probe.menu.hasAria ? "" : " (add aria-expanded so screen readers know its state)"}.` : "The menu button was clicked and the menu did not both open and close. A phone visitor may not be able to reach the pages." });
      const k = probe.keyboard;
      checks.push({ id: "render-keyboard", group: "Rendered", status: !k.focusable ? "fail" : (k.focusTested ?? 0) >= 3 && !k.focusVisible ? "warn" : k.skipLink ? "ok" : "warn", label: "Keyboard use",
        detail: !k.focusable ? "No control can be reached with the keyboard." : `${k.focusable} controls can be reached with the keyboard; ${k.focusVisible}/${k.focusTested} tested ones show where the focus is${k.skipLink ? "" : "; there is no skip-to-content link"}.${(k.focusTested ?? 0) >= 3 && !k.focusVisible ? " Add a visible :focus-visible style." : ""}` });
    }
    const notRun = ["form submission (a static site has no server to test against)", "comparison of screenshots with the reference", "performance score (Lighthouse)"];
    if (!probe) notRun.unshift("mobile menu and keyboard test (the browser could not run it)");
    return { available: true, checks, screenshots, error: firstError || undefined, ran, notRun };
  } catch (e) {
    checks.push({ id: "render", group: "Rendered", status: "warn", label: "Rendered check", detail: `The browser check could not finish: ${(e as Error).message}` });
    return { available: true, checks, screenshots, error: (e as Error).message };
  } finally {
    cdp?.close();
    if (browser) { try { browser.kill(); } catch { /* already gone */ } }
    if (server) { const sv = server; await new Promise<void>((r) => { sv.close(() => r()); sv.closeAllConnections?.(); }); }
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Runs a script inside the draft opened in a real browser and returns what it returned. For behaviour that needs real frames and scrolling (a stepper following the scroll, tabs
    switching, a counter running): the script is an async expression, it may scroll and click, and its result must be JSON. Returns null when no browser is installed. */
export async function evalInSite(files: DraftFile[], expression: string, o: { width?: number; height?: number; timeoutMs?: number; page?: string } = {}): Promise<{ available: boolean; value?: unknown; error?: string }> {
  const bin = await browserPath(); if (!bin) return { available: false };
  const home = o.page || homePath(files) || htmlPages(files)[0]?.path;
  if (!home) return { available: true, error: "The site has no page to open." };
  const dir = await mkdtemp(join(tmpdir(), "elanstercms-eval-")); const profile = join(dir, ".profile");
  let server: Server | null = null; let browser: ChildProcess | null = null; let cdp: Cdp | null = null;
  try {
    await mkdir(profile, { recursive: true });
    for (const f of files) {
      const p = resolve(dir, "./" + f.path.replace(/^\/+/, ""));
      if (p !== dir && !p.startsWith(dir + sep)) continue;
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, f.b64 ? Buffer.from(f.content, "base64") : f.content);
    }
    const s = await serve(dir); server = s.server;
    const launched = await launch(bin, profile); browser = launched.proc; cdp = await Cdp.open(launched.ws);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" }) as { targetId: string };
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true }) as { sessionId: string };
    await cdp.send("Page.enable", {}, sessionId); await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: o.width ?? 1280, height: o.height ?? 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    const loaded = new Promise<void>((r) => { const off = cdp!.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, 15_000); });
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${s.port}/${home.replace(/^\/+/, "")}` }, sessionId);
    await loaded; await wait(400);
    const res = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, timeout: o.timeoutMs ?? 30_000 }, sessionId) as { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
    if (res.exceptionDetails) return { available: true, error: res.exceptionDetails.exception?.description || res.exceptionDetails.text || "The script failed." };
    return { available: true, value: res.result?.value };
  } catch (e) { return { available: true, error: (e as Error).message }; }
  finally {
    cdp?.close(); if (browser) { try { browser.kill(); } catch { /* already gone */ } }
    if (server) { const sv = server; await new Promise<void>((r) => { sv.close(() => r()); sv.closeAllConnections?.(); }); }
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

const MOTION_FACTS = `(function(){var all=document.querySelectorAll('*'),sticky=0,fixed=0,anim=0,trans=0,styled=0;for(var i=0;i<all.length&&i<4000;i++){var e=all[i],cs=getComputedStyle(e);if(cs.position==='sticky')sticky++;if(cs.position==='fixed')fixed++;if(cs.animationName&&cs.animationName!=='none')anim++;if(cs.transitionDuration&&cs.transitionDuration!=='0s')trans++;var st=e.getAttribute('style')||'';if(st.indexOf('transform')>-1||st.indexOf('opacity')>-1)styled++;}return {sticky:sticky,fixed:fixed,anim:anim,trans:trans,styled:styled,running:(document.getAnimations?document.getAnimations().length:0),height:document.documentElement.scrollHeight,sections:document.querySelectorAll('section').length,videos:document.querySelectorAll('video').length,canvases:document.querySelectorAll('canvas').length,svgs:document.querySelectorAll('svg').length};})()`;

export type ShotImage = { type: "image/jpeg"; b64: string };
/** Opens a LIVE page in a real browser and looks at it the way a person would: the top of the page, then scrolled down in steps (so reveal and scroll effects have run), then a phone view,
    plus measured facts about its motion (sticky and fixed parts, CSS and script-driven animation). The pictures are only handed to the AI to look at; they are never stored or put on a site.
    A public https address only (unless allowLocal, for tests). Returns nothing when no browser is installed. */
export async function shootUrl(url: string, o: { allowLocal?: boolean; slices?: number; timeoutMs?: number } = {}): Promise<{ available: boolean; shots: ShotImage[]; facts: string; error?: string }> {
  const bin = await browserPath(); if (!bin) return { available: false, shots: [], facts: "" };
  try { const u = new URL(url); if (!o.allowLocal) { if (u.protocol !== "https:") return { available: true, shots: [], facts: "", error: "Only https pages can be opened." }; await assertPublicUrl(u, true); } }
  catch (e) { return { available: true, shots: [], facts: "", error: (e as Error).message }; }
  const dir = await mkdtemp(join(tmpdir(), "elanstercms-shoot-")); const profile = join(dir, ".profile");
  let browser: ChildProcess | null = null; let cdp: Cdp | null = null; const shots: ShotImage[] = []; let facts = "";
  try {
    await mkdir(profile, { recursive: true });
    const launched = await launch(bin, profile, true); browser = launched.proc; cdp = await Cdp.open(launched.ws);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" }) as { targetId: string };
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true }) as { sessionId: string };
    await cdp.send("Page.enable", {}, sessionId); await cdp.send("Runtime.enable", {}, sessionId);
    const open = async (width: number, height: number) => {
      await cdp!.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 }, sessionId);
      const loaded = new Promise<void>((r) => { const off = cdp!.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, o.timeoutMs ?? 20_000); });
      await cdp!.send("Page.navigate", { url }, sessionId); await loaded; await wait(2500);
    };
    const shot = async () => { const s = await cdp!.send("Page.captureScreenshot", { format: "jpeg", quality: 70, fromSurface: true, captureBeyondViewport: false }, sessionId) as { data?: string }; if (s.data) shots.push({ type: "image/jpeg", b64: s.data }); };
    const measure = async () => { const r = await cdp!.send("Runtime.evaluate", { expression: MOTION_FACTS, returnByValue: true }, sessionId) as { result?: { value?: Record<string, number> } }; return r.result?.value; };
    await open(1440, 900); await shot();
    const before = await measure();
    for (let i = 1; i <= (o.slices ?? 3); i++) { await cdp.send("Runtime.evaluate", { expression: `window.scrollTo(0, ${i * 800})` }, sessionId); await wait(1100); await shot(); }
    const after = await measure();
    await open(390, 844); await shot();
    if (after) facts = `MOTION OBSERVED on the live reference while scrolling it in a browser (measured): ${after.sticky} sticky parts, ${after.fixed} fixed parts, ${after.anim} elements with CSS animation, ${after.trans} elements with CSS transitions, ${after.running} animations running, elements with script-driven inline transform or opacity ${before?.styled ?? 0} before scrolling and ${after.styled} after (script-driven reveal and scroll effects), ${after.sections} sections, page height ${after.height}px, ${after.videos} videos, ${after.canvases} canvases, ${after.svgs} SVG graphics. Nothing about motion that is not listed here was observed.`;
    return { available: true, shots, facts };
  } catch (e) { return { available: true, shots, facts, error: (e as Error).message }; }
  finally {
    cdp?.close(); if (browser) { try { browser.kill(); } catch { /* already gone */ } }
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** A started headless browser with one page attached, for callers that drive the page themselves (the reference scan). Returns null when no browser is installed. */
export type OpenBrowser = { cdp: Cdp; sessionId: string; close: () => Promise<void> };
export async function openBrowser(profile: string, allowNet = false): Promise<OpenBrowser | null> {
  const bin = await browserPath(); if (!bin) return null;
  let proc: ChildProcess | null = null; let cdp: Cdp | null = null;
  try {
    const launched = await launch(bin, profile, allowNet); proc = launched.proc; cdp = await Cdp.open(launched.ws);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" }) as { targetId: string };
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true }) as { sessionId: string };
    await cdp.send("Page.enable", {}, sessionId); await cdp.send("Runtime.enable", {}, sessionId);
    const c = cdp; const p = proc;
    return { cdp: c, sessionId, close: async () => { c.close(); try { p.kill(); } catch { /* already gone */ } } };
  } catch { cdp?.close(); try { proc?.kill(); } catch { /* already gone */ } return null; }
}

/** Writes a site's files to a temporary folder, serves it on a local address, runs fn with that address, and cleans up. For tools that need to open the BUILT site like a visitor would. */
export async function withServedSite<T>(files: DraftFile[], fn: (base: string, home: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "elanstercms-serve-"));
  let server: Server | null = null;
  try {
    for (const f of files) {
      const p = resolve(dir, "./" + f.path.replace(/^\/+/, ""));
      if (p !== dir && !p.startsWith(dir + sep)) continue;
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, f.b64 ? Buffer.from(f.content, "base64") : f.content);
    }
    const s = await serve(dir); server = s.server;
    return await fn(`http://127.0.0.1:${s.port}`, homePath(files) || htmlPages(files)[0]?.path || "index.html");
  // the browser keeps its connections open (keep-alive), and close() waits for them: 35 to 65 s per call, which froze look_at_site past its time limit.
  // Every open connection is ended first, so the site is gone at once.
  } finally { if (server) { const sv = server; await new Promise<void>((r) => { sv.close(() => r()); sv.closeAllConnections?.(); }); } await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
