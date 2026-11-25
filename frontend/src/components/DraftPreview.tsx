"use client";
import { useEffect, useMemo, useRef } from "react";

export type DFile = { path: string; content: string; b64?: boolean };
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", mp4: "video/mp4", json: "application/json", txt: "text/plain" };
const ext = (p: string) => p.split(".").pop()!.toLowerCase();
const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");
const norm = (base: string, rel: string) => { const out: string[] = []; for (const s of (base + rel.split(/[?#]/)[0]).split("/")) { if (s === ".") continue; if (s === "..") out.pop(); else out.push(s); } return out.join("/"); };
const local = (h: string) => !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(h);
const safeJs = (s: string) => s.replace(/<\/script/gi, "<\\/script");
const IMG = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
/** A file as a data: address, exactly as the preview uses it (so a clicked picture can be traced back to its file). */
export const dataUrl = (f: DFile) => `data:${MIME[ext(f.path)] ?? "application/octet-stream"};${f.b64 ? "base64," + f.content : "charset=utf-8," + encodeURIComponent(f.content)}`;

/** Which draft file (or outside address) a picture clicked in the preview came from. */
export function assetPathFor(files: DFile[], src: string): string | null {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  let dec = src; try { dec = decodeURIComponent(src); } catch { /* keep as is */ }
  for (const f of files) { if (!IMG.test(f.path)) continue; const u = dataUrl(f); if (u === src) return f.path; try { if (decodeURIComponent(u) === dec) return f.path; } catch { /* ignore */ } }
  return null;
}

/** Top-level <svg> elements in source order: the same count the backend uses (draftassets.ts svgRanges). */
function tagSvgs(html: string) {
  const re = /<svg\b|<\/svg\s*>/gi; let depth = 0; const starts: number[] = [];
  for (let m; (m = re.exec(html)); ) { if (m[0][1] !== "/") { if (depth++ === 0) starts.push(m.index); } else if (depth > 0) depth--; }
  for (let i = starts.length - 1; i >= 0; i--) html = html.slice(0, starts[i] + 4) + ` data-el-svg="${i}"` + html.slice(starts[i] + 4);
  return html;
}

/* Click-to-edit inside the preview frame (draft editor only). Text: click and type, Enter or click away saves, Escape cancels.
   Pictures (img, CSS backgrounds) and inline vectors: a click asks the CMS to replace them. Links and forms do nothing while editing. */
const EDITOR_JS = `(function(){
var s=document.createElement("style");s.textContent=".el-hover{outline:2px dashed #f26f2c!important;outline-offset:2px;cursor:pointer}.el-editing{outline:2px solid #f26f2c!important;outline-offset:2px;background:rgba(242,111,44,.08)!important;cursor:text}[data-reveal],.reveal,[data-aos],.fade-in,.fade-up{opacity:1!important;transform:none!important}";(document.head||document.documentElement).appendChild(s);
var post=function(m){parent.postMessage({elEdit:m},"*")},L=/\\p{L}/u,norm=function(t){return String(t||"").replace(/\\s+/g," ").trim()};
function txt(el){var o="";(function w(n){n.childNodes.forEach(function(c){if(c.nodeType===3)o+=c.nodeValue;else if(c.nodeType===1){if(c.tagName==="BR")o+=" ";else if(!/^(SCRIPT|STYLE|SVG|svg|NOSCRIPT|TEMPLATE)$/.test(c.tagName))w(c)}})})(el);return norm(o)}
function own(el){for(var i=0;i<el.childNodes.length;i++){var n=el.childNodes[i];if(n.nodeType===3&&L.test(n.nodeValue))return true}return false}
function textEl(t){for(var el=t;el&&el!==document.body&&el!==document.documentElement;el=el.parentElement){if(el.closest("svg,script,style"))return null;if(own(el))return el}return null}
function bg(t){for(var el=t,i=0;el&&el.nodeType===1&&i<4;el=el.parentElement,i++){var b=getComputedStyle(el).backgroundImage,m=b&&b.match(/url\\(["']?([\\s\\S]*?)["']?\\)/);if(m)return m[1]}return null}
function pick(t){if(!t||!t.closest)return null;var img=t.closest("img");if(img)return{k:"image",el:img,src:img.currentSrc||img.src};var sv=t.closest("[data-el-svg]");if(sv)return{k:"svg",el:sv};var te=textEl(t);if(te)return{k:"text",el:te};var b=bg(t);if(b)return{k:"image",el:t,src:b};return null}
var hov=null,ed=null,before="",beforeHTML="";
document.addEventListener("mouseover",function(e){if(ed)return;var p=pick(e.target),el=p&&p.el;if(hov&&hov!==el)hov.classList.remove("el-hover");if(el){el.classList.add("el-hover");hov=el}},true);
function finish(cancel){if(!ed)return;var el=ed;ed=null;el.removeAttribute("contenteditable");el.classList.remove("el-editing");var after=txt(el);if(cancel||!after){el.innerHTML=beforeHTML;return}if(after!==before)post({type:"text",before:before,after:after,tag:el.tagName.toLowerCase()})}
document.addEventListener("click",function(e){if(ed&&ed.contains(e.target))return;if(ed)finish(false);if(e.target.closest&&e.target.closest("a,button,form,label,summary"))e.preventDefault();var p=pick(e.target);if(!p)return;e.preventDefault();e.stopPropagation();
if(p.k==="image")post({type:"image",src:p.src});else if(p.k==="svg")post({type:"svg",index:+p.el.getAttribute("data-el-svg")});
else{ed=p.el;before=txt(ed);beforeHTML=ed.innerHTML;ed.classList.remove("el-hover");ed.classList.add("el-editing");ed.setAttribute("contenteditable","true");ed.focus()}},true);
document.addEventListener("keydown",function(e){if(!ed)return;if(e.key==="Escape"){e.preventDefault();finish(true)}else if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();finish(false)}},true);
document.addEventListener("focusout",function(e){if(ed&&e.target===ed)finish(false)},true);
document.addEventListener("paste",function(e){if(!ed)return;e.preventDefault();var t=(e.clipboardData||window.clipboardData).getData("text");document.execCommand("insertText",false,t.replace(/\\s+/g," "))},true);
document.addEventListener("submit",function(e){e.preventDefault()},true);
var st=0;addEventListener("scroll",function(){clearTimeout(st);st=setTimeout(function(){post({type:"scroll",y:scrollY})},150)},{passive:true});
})();`;

/** One page of the website with its CSS, scripts, pictures and fonts put inside it, so it can be shown without saving anything anywhere.
    Links to other pages tell the screen to switch pages. With `editable`, the click-to-edit script is added. */
export function srcDoc(files: DFile[], page: string, opts: { editable?: boolean; scrollY?: number } = {}) {
  const get = (p: string) => files.find((x) => x.path === p);
  const cssFix = (css: string, dir: string) => css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _q, u: string) => { if (!local(u) || u.startsWith("data:")) return m; const f = get(norm(dir, u)); return f ? `url("${dataUrl(f)}")` : m; });
  const base = dirOf(page); let html = get(page)?.content ?? "";
  // Image paths written in JavaScript (sliders, galleries) resolve against the page at run time, so they are inlined from the page's folder.
  const jsFix = (js: string) => js.replace(/(["'`])([^"'`\s]+?\.(?:png|jpe?g|webp|gif|svg|avif))\1/gi, (m, q: string, u: string) => { if (!local(u)) return m; const f = get(norm(base, u)); return f ? q + dataUrl(f) + q : m; });
  if (opts.editable) html = tagSvgs(html);
  html = html.replace(/<link\b[^>]*>/gi, (m) => { const h = m.match(/href=["']([^"']+)["']/i)?.[1]; if (!h || !local(h)) return m; const f = get(norm(base, h)); if (!f) return m;
    return /stylesheet/i.test(m) ? `<style>${cssFix(f.content, dirOf(f.path))}</style>` : /icon/i.test(m) ? m.replace(h, dataUrl(f)) : m; });
  html = html.replace(/<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, _a, h: string) => { if (!local(h)) return m; const f = get(norm(base, h)); return f ? `<script>${safeJs(jsFix(f.content))}</script>` : m; });
  html = html.replace(/(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)(<\/script>)/gi, (_m, a: string, js: string, b: string) => a + jsFix(js) + b);
  html = html.replace(/(\s(?:src|poster|data-src|data-bg|data-background)=)(["'])([^"']+)\2/gi, (m, pre: string, q: string, h: string) => { if (!local(h)) return m; const f = get(norm(base, h)); return f && !/^(html?|css|js)$/.test(ext(f.path)) ? `${pre}${q}${dataUrl(f)}${q}` : m; });
  html = html.replace(/(\s(?:srcset|data-srcset)=)(["'])([^"']+)\2/gi, (_m, pre: string, q: string, set: string) => pre + q + set.split(",").map((c) => { const [u, ...rest] = c.trim().split(/\s+/); const f = u && local(u) ? get(norm(base, u)) : undefined; return [f ? dataUrl(f) : u, ...rest].join(" "); }).join(", ") + q);
  html = cssFix(html, base);
  const nav = opts.editable ? `<script>${EDITOR_JS}</script>`
    : `<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href");if(/^(https?:|mailto:|tel:|#|javascript:)/i.test(h))return;e.preventDefault();parent.postMessage({aiGo:h.split("#")[0].split("?")[0]},"*")});</script>`;
  const restore = opts.scrollY ? `<script>addEventListener("load",function(){scrollTo(0,${Math.round(opts.scrollY)})})</script>` : "";
  return html.includes("</body>") ? html.replace("</body>", nav + restore + "</body>") : html + nav + restore;
}

export type EditMsg = { type: "text"; before: string; after: string; tag: string } | { type: "image"; src: string } | { type: "svg"; index: number };

/** The website preview: page buttons and a sandboxed frame (the site's scripts can never touch the CMS).
    With `editable` + `onEdit`, clicks inside the page edit text, pictures and vectors (see EDITOR_JS). */
export function Preview({ files, page, setPage, height = "74vh", editable = false, onEdit }: { files: DFile[]; page: string; setPage: (p: string) => void; height?: string; editable?: boolean; onEdit?: (m: EditMsg) => void }) {
  const pages = files.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.path);
  const scroll = useRef<Record<string, number>>({});
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => { const h = (e: MessageEvent) => {
    if (e.source !== frame.current?.contentWindow) return;
    const g = e.data?.aiGo; if (typeof g === "string") { const p = norm(dirOf(page), g) || "index.html"; if (pages.includes(p)) setPage(p); return; }
    const m = e.data?.elEdit; if (!m || typeof m !== "object") return;
    if (m.type === "scroll") { scroll.current[page] = Number(m.y) || 0; return; }
    onEdit?.(m as EditMsg);
  };
    window.addEventListener("message", h); return () => window.removeEventListener("message", h); }, [pages.join("|"), page, onEdit]); // eslint-disable-line
  const doc = useMemo(() => srcDoc(files, page, { editable, scrollY: editable ? scroll.current[page] : 0 }), [files, page, editable]);
  return (<div className="card" style={{ padding: 12 }}>
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>{pages.map((p) => <button key={p} className={"btn sm" + (page === p ? " dark" : "")} onClick={() => setPage(p)}>{p}</button>)}</div>
    <iframe ref={frame} title="Website preview" sandbox="allow-scripts" srcDoc={doc} style={{ width: "100%", height, border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff" }} />
  </div>);
}
