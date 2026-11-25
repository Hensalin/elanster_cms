"use client";
import { useEffect, useRef, useState } from "react";
import { prevUrl } from "@/lib/gallery";

/** A live thumbnail of a template. The page is only loaded while the card is near the screen (so 2,000 templates never load at once),
    it is scaled to fit the card, and on hover it scrolls down to show more of the design. */
export function Thumb({ slug, name, children }: { slug: string; name: string; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null); const fr = useRef<HTMLIFrameElement>(null);
  const [near, setNear] = useState(false); const [ready, setReady] = useState(false); const [scale, setScale] = useState(.25);
  useEffect(() => {
    const el = box.current!; const io = new IntersectionObserver(([e]) => { setNear(e.isIntersecting); if (!e.isIntersecting) setReady(false); }, { rootMargin: "400px" });
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 1280)); io.observe(el); ro.observe(el); setScale(el.clientWidth / 1280);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);
  const scroll = (to: number) => { try { fr.current?.contentWindow?.scrollTo({ top: to, behavior: "smooth" }); } catch { /* preview not ready */ } };
  return (<div ref={box} className="mk-thumb" onMouseEnter={() => scroll(520)} onMouseLeave={() => scroll(0)}>
    {!ready && <div className="ph" />}
    {near && <iframe ref={fr} className={ready ? "on" : ""} src={prevUrl(slug)} title={`${name} preview`} tabIndex={-1} aria-hidden onLoad={() => setReady(true)} style={{ transform: `scale(${scale})` }} />}
    {children}
  </div>);
}
