"use client";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";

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

/* The editor script inside the preview frame (draft editor only). One click SELECTS what is under the pointer (text, picture, icon,
   video or any block), draws a coloured box over it and tells the CMS what it is, so the right-hand panel can show only the options
   that fit. Double-click on text edits it in place (Enter saves, Escape cancels). The CMS can ask the frame to select the parent or the
   whole section, to highlight an element again after the page is rebuilt, or to scroll back. An element is described by its path:
   the index of each ancestor among its element siblings from <body> down, plus the tag names along the way (the server checks both). */
const EDITOR_JS = `(function(){
var s=document.createElement("style");s.textContent=".el-hover{outline:2px dashed #f26f2c!important;outline-offset:2px;cursor:pointer}.el-editing{outline:2px solid #f26f2c!important;outline-offset:2px;background:rgba(242,111,44,.12)!important;cursor:text}iframe{pointer-events:none!important}[data-reveal],.reveal,[data-aos],.fade-in,.fade-up{opacity:1!important;transform:none!important}";(document.head||document.documentElement).appendChild(s);
var post=function(m){parent.postMessage({elEdit:m},"*")},L=/\\p{L}/u,norm=function(t){return String(t||"").replace(/\\s+/g," ").trim()};
function txt(el){var o="";(function w(n){n.childNodes.forEach(function(c){if(c.nodeType===3)o+=c.nodeValue;else if(c.nodeType===1){if(c.tagName==="BR")o+=" ";else if(!/^(SCRIPT|STYLE|SVG|svg|NOSCRIPT|TEMPLATE)$/.test(c.tagName))w(c)}})})(el);return norm(o)}
function own(el){for(var i=0;i<el.childNodes.length;i++){var n=el.childNodes[i];if(n.nodeType===3&&L.test(n.nodeValue))return true}return false}
function textEl(t){for(var el=t;el&&el!==document.body&&el!==document.documentElement;el=el.parentElement){if(el.closest("svg,script,style"))return null;if(own(el))return el}return null}
function bg(t){for(var el=t,i=0;el&&el.nodeType===1&&i<4;el=el.parentElement,i++){var b=getComputedStyle(el).backgroundImage,m=b&&b.match(/url\\(["']?([\\s\\S]*?)["']?\\)/);if(m)return m[1]}return null}
function pick(t){if(!t||!t.closest||t.closest("#el-add-ui"))return null;var fr=t.closest("iframe,video")||(t.querySelector&&t.querySelector(":scope > iframe, :scope > video, :scope > div > iframe"));if(fr)return{k:"video",el:fr,src:fr.getAttribute("src")||fr.currentSrc||""};var img=t.closest("img");if(img)return{k:"image",el:img,src:img.currentSrc||img.src};var sv=t.closest("[data-el-svg]");if(sv)return{k:"svg",el:sv};var te=textEl(t);if(te)return{k:"text",el:te};var b=bg(t);if(b)return{k:"image",el:t,src:b};return null}
function hex(c){var m=String(c).match(/rgba?\\((\\d+)[ ,]+(\\d+)[ ,]+(\\d+)(?:[ ,/]+([\\d.]+%?))?/);if(!m)return"";if(m[4]!==undefined&&parseFloat(m[4])===0)return"transparent";return"#"+[m[1],m[2],m[3]].map(function(x){return(+x).toString(16).padStart(2,"0")}).join("")}
function pathOf(el){var path=[],tags=[];for(var n=el;n&&n!==document.body&&n.parentElement;n=n.parentElement){var i=0;for(var c=n.parentElement.firstElementChild;c&&c!==n;c=c.nextElementSibling)i++;path.unshift(i);tags.unshift(n.tagName.toLowerCase())}return{path:path,tags:tags}}
var selEl=null,hov=null,ed=null,before="",beforeHTML="",cur=-1;
var bx=document.createElement("div");bx.id="el-sel-box";bx.style.cssText="position:absolute;z-index:2147483645;pointer-events:none;border:2px solid #f26f2c;background:rgba(242,111,44,.10);border-radius:4px;display:none;box-sizing:border-box";document.body.appendChild(bx);
function box(el){if(!el||!el.isConnected){bx.style.display="none";return}var r=el.getBoundingClientRect();bx.style.display="block";bx.style.left=(r.left+scrollX)+"px";bx.style.top=(r.top+scrollY)+"px";bx.style.width=r.width+"px";bx.style.height=r.height+"px"}
addEventListener("resize",function(){box(selEl)});addEventListener("load",function(){box(selEl)});if(window.ResizeObserver)new ResizeObserver(function(){box(selEl)}).observe(document.body);
function attrs(el){return{alt:el.getAttribute("alt")||"",target:el.getAttribute("target")||"",rel:el.getAttribute("rel")||"",ariaLabel:el.getAttribute("aria-label")||"",title:el.getAttribute("title")||""}}
function styleOf(cs){var al=cs.textAlign,w=String(cs.fontWeight),dec=String(cs.textDecorationLine||"none");
return{color:hex(cs.color),background:hex(cs.backgroundColor),fontSize:cs.fontSize,fontWeight:w==="bold"?"700":w==="normal"?"400":(/^[0-9]+$/.test(w)?w:"400"),textAlign:al==="start"?"left":al==="end"?"right":al,borderRadius:cs.borderTopLeftRadius,fontFamily:cs.fontFamily,lineHeight:cs.lineHeight,letterSpacing:cs.letterSpacing,padding:cs.padding,margin:cs.margin,borderWidth:cs.borderTopWidth,borderStyle:cs.borderTopStyle,borderColor:hex(cs.borderTopColor),boxShadow:cs.boxShadow,opacity:cs.opacity,textTransform:cs.textTransform,fontStyle:cs.fontStyle,textDecoration:dec==="none"?"none":dec.split(" ")[0],display:cs.display}}
function info(el,kind,extra){var cs=getComputedStyle(el),pt=pathOf(el),sec=el.closest("[data-el-sec]"),a=el.closest("a[href]");
var o={type:"select",kind:kind,tag:el.tagName.toLowerCase(),path:pt.path,tags:pt.tags,style:styleOf(cs),attrs:attrs(el),sec:sec?{index:+sec.getAttribute("data-el-sec"),kind:sec.getAttribute("data-el-kind")||"",hidden:sec.hasAttribute("data-el-hidden")}:null,link:null};
if(a&&document.body.contains(a)){var ap=pathOf(a);o.link=Object.assign({href:a.getAttribute("href")||"",path:ap.path,tags:ap.tags},attrs(a))}
for(var k in extra)o[k]=extra[k];return o}
function iconColor(el){var all=[el].concat([].slice.call(el.querySelectorAll("*")));for(var i=0;i<all.length;i++){var cs=getComputedStyle(all[i]),s=cs.stroke,f=cs.fill;if(s&&s!=="none"&&hex(s))return hex(s);if(all[i]!==el&&f&&f!=="none"&&hex(f))return hex(f)}return hex(getComputedStyle(el).color)}
function choose(p){if(hov){hov.classList.remove("el-hover");hov=null}selEl=p.el;box(p.el);var x={};if(p.k==="text")x.text=txt(p.el);else if(p.k==="image"||p.k==="video")x.src=p.src;else if(p.k==="svg"){x.index=+p.el.getAttribute("data-el-svg");x.iconColor=iconColor(p.el)}post(info(p.el,p.k==="block"?"block":p.k,x))}
function clear(){selEl=null;box(null)}
document.addEventListener("mouseover",function(e){if(ed)return;var p=pick(e.target),el=p&&p.el;if(hov&&hov!==el)hov.classList.remove("el-hover");if(el&&el!==selEl){el.classList.add("el-hover");hov=el}},true);
function startEdit(el){ed=el;before=txt(ed);beforeHTML=ed.innerHTML;ed.classList.remove("el-hover");ed.classList.add("el-editing");bx.style.display="none";ed.setAttribute("contenteditable","true");ed.focus()}
function finish(cancel){if(!ed)return;var el=ed;ed=null;el.removeAttribute("contenteditable");el.classList.remove("el-editing");var after=txt(el);box(selEl);if(cancel||!after){el.innerHTML=beforeHTML;return}if(after!==before)post({type:"text",before:before,after:after,tag:el.tagName.toLowerCase()})}
document.addEventListener("click",function(e){if(e.target.closest&&e.target.closest("#el-add-ui")){e.preventDefault();e.stopPropagation();if(cur>=0)post({type:"addAfter",index:cur});return}
if(ed&&ed.contains(e.target))return;if(ed)finish(false);if(e.target.closest&&e.target.closest("a,button,form,label,summary"))e.preventDefault();
var t=e.target;if(!t||t===document.documentElement||t===document.body){clear();post({type:"deselect"});return}
e.preventDefault();e.stopPropagation();choose(pick(t)||{k:"block",el:t})},true);
document.addEventListener("dblclick",function(e){var p=pick(e.target);if(p&&p.k==="text"){e.preventDefault();choose(p);startEdit(p.el)}},true);
document.addEventListener("keydown",function(e){if(!ed)return;if(e.key==="Escape"){e.preventDefault();finish(true)}else if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();finish(false)}},true);
document.addEventListener("focusout",function(e){if(ed&&e.target===ed)finish(false)},true);
document.addEventListener("paste",function(e){if(!ed)return;e.preventDefault();var t=(e.clipboardData||window.clipboardData).getData("text");document.execCommand("insertText",false,t.replace(/\\s+/g," "))},true);
document.addEventListener("submit",function(e){e.preventDefault()},true);
function byPath(path,tags){var el=document.body;for(var i=0;i<path.length;i++){var k=el.children[path[i]];var n=0,c=null;for(var j=0;j<el.children.length;j++){if(el.children[j].id==="el-sel-box"||el.children[j].id==="el-add-ui")continue;if(n===path[i]){c=el.children[j];break}n++}if(!c||c.tagName.toLowerCase()!==tags[i])return null;el=c}return el}
addEventListener("message",function(e){var d=e.data;if(!d)return;if(typeof d.elScroll==="number")scrollTo(0,d.elScroll);
else if(d.elSelect==="parent"&&selEl&&selEl.parentElement&&selEl.parentElement!==document.body)choose({k:"block",el:selEl.parentElement});
else if(d.elSelect==="section"&&selEl){var s=selEl.closest("[data-el-sec]");if(s)choose({k:"block",el:s})}
else if(d.elHighlight){var el=byPath(d.elHighlight.path,d.elHighlight.tags);if(el){selEl=el;box(el)}}
else if(d.elClear)clear()});
var st=0;addEventListener("scroll",function(){clearTimeout(st);st=setTimeout(function(){post({type:"scroll",y:scrollY})},150)},{passive:true});
var secs=[].slice.call(document.querySelectorAll("[data-el-sec]")).filter(function(x){return x.getAttribute("data-el-kind")!=="footer"});
if(secs.length){var bar=document.createElement("div");bar.id="el-add-ui";bar.style.cssText="position:fixed;left:0;right:0;height:0;z-index:2147483646;display:none;pointer-events:none";
bar.innerHTML='<div style="position:absolute;left:0;right:0;top:-1px;height:2px;background:#f26f2c"></div><button type="button" style="pointer-events:auto;position:absolute;left:50%;top:-15px;transform:translateX(-50%);height:30px;padding:0 14px;border:0;border-radius:999px;background:#f26f2c;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)">+ Add section</button>';
document.body.appendChild(bar);
document.addEventListener("mousemove",function(e){if(ed)return;var y=e.clientY,f=-1,by=0;for(var i=0;i<secs.length;i++){var b=secs[i].getBoundingClientRect().bottom;if(b>16&&b<innerHeight-16&&Math.abs(y-b)<=16){f=+secs[i].getAttribute("data-el-sec");by=b;break}}
if(f>=0){cur=f;bar.style.top=by+"px";bar.style.display="block"}else if(!(e.target.closest&&e.target.closest("#el-add-ui"))){bar.style.display="none";cur=-1}},true);
addEventListener("scroll",function(){bar.style.display="none";cur=-1},{passive:true});
document.addEventListener("mouseleave",function(){bar.style.display="none";cur=-1});}
})();`;

export type PreviewSection = { index: number; start: number; kind: string };
/** Marks each section's opening tag (data-el-sec, data-el-kind) using the positions the server found, so the editor script can draw the "add a section here" bar and the panel can act on the whole section. */
function tagSections(html: string, secs: PreviewSection[]) {
  for (const s of [...secs].sort((a, b) => b.start - a.start)) {
    const m = /^<[a-zA-Z][\w-]*/.exec(html.slice(s.start, s.start + 40)); if (!m) continue;
    html = html.slice(0, s.start + m[0].length) + ` data-el-sec="${s.index}" data-el-kind="${s.kind}"` + html.slice(s.start + m[0].length);
  }
  return html;
}

/** One page of the website with its CSS, scripts, pictures and fonts put inside it, so it can be shown without saving anything anywhere.
    Links to other pages tell the screen to switch pages. With `editable`, the editor script is added. */
export function srcDoc(files: DFile[], page: string, opts: { editable?: boolean; sections?: PreviewSection[] } = {}) {
  const get = (p: string) => files.find((x) => x.path === p);
  const cssFix = (css: string, dir: string) => css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _q, u: string) => { if (!local(u) || u.startsWith("data:")) return m; const f = get(norm(dir, u)); return f ? `url("${dataUrl(f)}")` : m; });
  const base = dirOf(page); let html = get(page)?.content ?? "";
  // Image paths written in JavaScript (sliders, galleries) resolve against the page at run time, so they are inlined from the page's folder.
  const jsFix = (js: string) => js.replace(/(["'`])([^"'`\s]+?\.(?:png|jpe?g|webp|gif|svg|avif))\1/gi, (m, q: string, u: string) => { if (!local(u)) return m; const f = get(norm(base, u)); return f ? q + dataUrl(f) + q : m; });
  if (opts.editable) html = tagSvgs(tagSections(html, opts.sections ?? []));
  html = html.replace(/<link\b[^>]*>/gi, (m) => { const h = m.match(/href=["']([^"']+)["']/i)?.[1]; if (!h || !local(h)) return m; const f = get(norm(base, h)); if (!f) return m;
    return /stylesheet/i.test(m) ? `<style>${cssFix(f.content, dirOf(f.path))}</style>` : /icon/i.test(m) ? m.replace(h, dataUrl(f)) : m; });
  html = html.replace(/<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, _a, h: string) => { if (!local(h)) return m; const f = get(norm(base, h)); return f ? `<script>${safeJs(jsFix(f.content))}</script>` : m; });
  html = html.replace(/(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)(<\/script>)/gi, (_m, a: string, js: string, b: string) => a + jsFix(js) + b);
  html = html.replace(/(\s(?:src|poster|data-src|data-bg|data-background)=)(["'])([^"']+)\2/gi, (m, pre: string, q: string, h: string) => { if (!local(h)) return m; const f = get(norm(base, h)); return f && !/^(html?|css|js)$/.test(ext(f.path)) ? `${pre}${q}${dataUrl(f)}${q}` : m; });
  html = html.replace(/(\s(?:srcset|data-srcset)=)(["'])([^"']+)\2/gi, (_m, pre: string, q: string, set: string) => pre + q + set.split(",").map((c) => { const [u, ...rest] = c.trim().split(/\s+/); const f = u && local(u) ? get(norm(base, u)) : undefined; return [f ? dataUrl(f) : u, ...rest].join(" "); }).join(", ") + q);
  html = cssFix(html, base);
  const nav = opts.editable ? `<script>${EDITOR_JS}</script>`
    : `<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href");if(/^(https?:|mailto:|tel:|#|javascript:)/i.test(h))return;e.preventDefault();parent.postMessage({aiGo:h.split("#")[0].split("?")[0]},"*")});</script>`;
  return html.includes("</body>") ? html.replace("</body>", nav + "</body>") : html + nav;
}

export type SelStyle = { color: string; background: string; fontSize: string; fontWeight: string; textAlign: string; borderRadius: string;
  fontFamily?: string; lineHeight?: string; letterSpacing?: string; padding?: string; margin?: string; borderWidth?: string; borderStyle?: string; borderColor?: string;
  boxShadow?: string; opacity?: string; textTransform?: string; fontStyle?: string; textDecoration?: string; display?: string };
export type SelAttrs = { alt: string; target: string; rel: string; ariaLabel: string; title: string };
/** What the editor script reports when something in the preview is clicked. */
export type Selection = { type: "select"; kind: "text" | "image" | "svg" | "video" | "block"; tag: string; path: number[]; tags: string[]; style: SelStyle; attrs: SelAttrs;
  sec: { index: number; kind: string; hidden?: boolean } | null;
  link: { href: string; path: number[]; tags: string[] } & Partial<SelAttrs> | null; text?: string; src?: string; index?: number; iconColor?: string };
export type EditMsg = { type: "text"; before: string; after: string; tag: string } | Selection | { type: "deselect" } | { type: "addAfter"; index: number };
export type PreviewHandle = { post: (msg: Record<string, unknown>) => void };

/** The website preview: page buttons and a sandboxed frame (the site's scripts can never touch the CMS).
    With `editable` + `onEdit`, clicks inside the page report what was clicked (see EDITOR_JS). `highlight` re-draws the selection box after the page is rebuilt. */
export const Preview = forwardRef<PreviewHandle, { files: DFile[]; page: string; setPage: (p: string) => void; height?: string; editable?: boolean; onEdit?: (m: EditMsg) => void; sections?: PreviewSection[] | null; highlight?: { path: number[]; tags: string[] } | null }>(
  function Preview({ files, page, setPage, height = "74vh", editable = false, onEdit, sections, highlight }, ref) {
    const pages = files.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.path);
    const scroll = useRef<Record<string, number>>({});
    const frame = useRef<HTMLIFrameElement>(null);
    useImperativeHandle(ref, () => ({ post: (msg) => frame.current?.contentWindow?.postMessage(msg, "*") }), []);
    useEffect(() => { const h = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const g = e.data?.aiGo; if (typeof g === "string") { const p = norm(dirOf(page), g) || "index.html"; if (pages.includes(p)) setPage(p); return; }
      const m = e.data?.elEdit; if (!m || typeof m !== "object") return;
      if (m.type === "scroll") { scroll.current[page] = Number(m.y) || 0; return; }
      onEdit?.(m as EditMsg);
    };
      window.addEventListener("message", h); return () => window.removeEventListener("message", h); }, [pages.join("|"), page, onEdit]); // eslint-disable-line
    const doc = useMemo(() => srcDoc(files, page, { editable, sections: sections ?? [] }), [files, page, editable, sections]);
    // After a save the page is rebuilt: put the reader back where they were and draw the selection box again.
    const restore = () => { const w = frame.current?.contentWindow; if (!w) return; const y = scroll.current[page]; if (y) w.postMessage({ elScroll: y }, "*"); if (highlight) w.postMessage({ elHighlight: highlight }, "*"); };
    return (<div className="card" style={{ padding: 12 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>{pages.map((p) => <button key={p} className={"btn sm" + (page === p ? " dark" : "")} onClick={() => setPage(p)}>{p}</button>)}</div>
      <iframe ref={frame} onLoad={restore} title="Website preview" sandbox="allow-scripts" srcDoc={doc} style={{ width: "100%", height, border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff" }} />
    </div>);
  });
