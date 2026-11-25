"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Monitor, Smartphone, Sparkles, Tablet, X } from "lucide-react";
import { api } from "@/components/ui";
import { srcName, type Ref } from "@/lib/gallery";
import { CloneSite } from "./CloneSite";

const W = { desktop: "100%", tablet: "820px", mobile: "390px" } as const;

/** Full-screen live preview inside the CMS: the creator's own public demo, shown in a frame you can scroll and click. Nothing is copied or saved. */
export function FullPreview({ r, onClose }: { r: Ref; onClose: () => void }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined); const [embeddable, setEmbeddable] = useState(true); const [live, setLive] = useState<string | null>(null); const [dev, setDev] = useState<keyof typeof W>("desktop");
  useEffect(() => { api<{ url: string | null; embeddable: boolean; live?: string | null }>(`/api/v1/admin/inspiration/${r.slug}/preview`).then((x) => { setUrl(x.url); setEmbeddable(x.embeddable !== false); setLive(x.live ?? null); }).catch(() => { setUrl(null); setEmbeddable(false); }); }, [r.slug]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k);
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  return (<div role="dialog" aria-modal="true" aria-label={`${r.name} full screen preview`} style={{ position: "fixed", inset: 0, zIndex: 200, background: "var(--panel)", display: "flex", flexDirection: "column" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}>
      <button className="btn sm" onClick={onClose} aria-label="Close preview"><X size={15} /> Close</button>
      <div style={{ minWidth: 0 }}><b>{r.name}</b> <small className="mut">{r.creator ? `by ${r.creator} · ` : ""}{srcName(r)}{r.categoryLabels.length ? ` · ${r.categoryLabels.join(", ")}` : ""}</small></div>
      <span style={{ flex: 1 }} />
      {([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([d, I]) => <button key={d} className={"btn sm" + (dev === d ? " dark" : "")} aria-pressed={dev === d} onClick={() => setDev(d)} aria-label={d}><I size={14} /></button>)}
      <CloneSite slug={r.slug} name={r.name} hasDemo={!!r.preview} />
      <Link className="btn sm dark" href={`/inspiration/${r.slug}/redesign`}><Sparkles size={14} /> Use as Design Reference</Link>
      {r.preview && <a className="btn sm" href={r.preview} target="_blank" rel="noopener noreferrer" title="Open the creator's live demo in a new tab"><ExternalLink size={14} /> Live demo</a>}
      <a className="btn sm" href={r.url} target="_blank" rel="noopener noreferrer" title="Open the original listing in a new tab"><ExternalLink size={14} /> Listing</a>
    </div>
    <div style={{ flex: 1, display: "flex", justifyContent: "center", background: "var(--bg)", padding: dev === "desktop" ? 0 : 16, minHeight: 0 }}>
      {url === undefined ? <div className="skel" aria-busy="true" style={{ width: "100%", margin: 20 }}><div /><div /></div>
        : url && embeddable ? <iframe src={url} title={`${r.name} live preview`} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
            style={{ width: W[dev], maxWidth: "100%", height: "100%", border: 0, background: "#fff", borderRadius: dev === "desktop" ? 0 : 12, transition: "width .3s" }} />
        : live ? <iframe src={live} title={`${r.name} live preview`} sandbox="allow-scripts allow-popups allow-forms"
            style={{ width: W[dev], maxWidth: "100%", height: "100%", border: 0, background: "#fff", borderRadius: dev === "desktop" ? 0 : 12, transition: "width .3s" }} />
        : r.thumb && r.source !== "framer" ? <div style={{ overflow: "auto", width: "100%", display: "grid", justifyItems: "center", alignContent: "start", gap: 14, padding: 20 }}>
          <img src={r.thumb} alt={`${r.name} preview image from ${srcName(r)}`} referrerPolicy="no-referrer" style={{ width: "min(1200px, 100%)", height: "auto", borderRadius: 12, border: "1px solid var(--line)" }} />
          <p className="mut" style={{ margin: 0, textAlign: "center" }}>{url && !embeddable ? "This marketplace demo opens on the creator's site." : "This site will not show inside another website."}{" "}
            {url ? <a className="btn dark" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open the live website</a> : <a href={r.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Open the original listing</a>}</p></div>
        : <div className="mk-empty" style={{ margin: "auto" }}>{url && !embeddable ? "This demo opens on the creator's site." : "No public preview was found for this listing."}{" "}
            {url ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Open the live website</a> : <a href={r.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Open the original listing</a>}.</div>}
    </div>
  </div>);
}
