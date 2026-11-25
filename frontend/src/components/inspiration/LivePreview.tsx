"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/ui";
import type { Ref } from "@/lib/gallery";
import { Placeholder } from "./Placeholder";

/** Shows the creator's own public preview site inside the CMS (a live frame; nothing is downloaded, stored or copied).
    The preview is only loaded when it is near the screen. If the creator's site cannot be framed, the placeholder stays and the original link is used.
    Webflow, ThemeForest and most award-site demos refuse to be shown in a frame, so a listing with a thumbnail shows that image instead
    (loaded straight from the listing site, never stored); if the image fails, the live frame is tried. */
export function LivePreview({ r, big }: { r: Ref; big?: boolean }) {
  const box = useRef<HTMLDivElement>(null); const [near, setNear] = useState(false); const [url, setUrl] = useState<string | null | undefined>(undefined); const [embeddable, setEmbeddable] = useState(true); const [ready, setReady] = useState(false); const [w, setW] = useState(300);
  const [thumbOk, setThumbOk] = useState(true);
  // A real public demo is shown live; the hotlinked listing picture is only a fallback when there is no demo
  // or the demo refuses to be framed. Never hide an available demo behind a static thumbnail.
  // Cards always show the listing's cover picture when there is one (many demos refuse to be framed and showed a blocked-frame icon). The big view tries the live demo first.
  const useThumb = !!r.thumb && thumbOk && (!big || !r.preview || (url !== undefined && (!url || !embeddable)));
  useEffect(() => {
    const el = box.current!; const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "300px" }); const ro = new ResizeObserver(() => setW(el.clientWidth));
    io.observe(el); ro.observe(el); setW(el.clientWidth); return () => { io.disconnect(); ro.disconnect(); };
  }, []);
  useEffect(() => { if (near && !useThumb && url === undefined) api<{ url: string | null; embeddable: boolean }>(`/api/v1/admin/inspiration/${r.slug}/preview`).then((x) => { setUrl(x.url); setEmbeddable(x.embeddable !== false); }).catch(() => { setUrl(null); setEmbeddable(false); }); }, [near, useThumb, url, r.slug]);
  const scale = w / 1280;
  return (<div ref={box} className="mk-thumb" style={{ aspectRatio: big ? "16 / 10" : undefined }}>
    {useThumb ? <img src={r.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setThumbOk(false)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
      : <>{(!ready || !embeddable) && <div style={{ position: "absolute", inset: 0 }}><Placeholder r={r} big={big} /></div>}
        {near && url && embeddable && <iframe src={url} title={`${r.name} live preview`} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups"
          className={ready ? "on" : ""} onLoad={() => setReady(true)} style={{ transform: `scale(${scale})`, pointerEvents: "none" }} tabIndex={-1} />}
        {url && !embeddable && <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
          style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", padding: "7px 12px", borderRadius: 8, background: "var(--dark)", color: "#fff", fontSize: 12, textDecoration: "none", whiteSpace: "nowrap" }}>Open live website ↗</a>}</>}
  </div>);
}
