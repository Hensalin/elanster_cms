"use client";
import { useEffect, useRef, useState } from "react";

/** A page (or a piece of one) shown small: rendered 1280px wide and scaled down to fit its box. The frame is not clickable
    itself, so the buttons around it stay in charge. Used by the 4-styles comparison and the insert picker's live previews. */
export function Thumb({ doc, title, height = 300 }: { doc: string; title: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null); const [s, setS] = useState(0.3); const [h, setH] = useState(height);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => { setS(el.clientWidth / 1280 || 0.3); setH(el.clientHeight); }); ro.observe(el); return () => ro.disconnect(); }, []);
  return (<div ref={box} style={{ position: "relative", overflow: "hidden", height, border: "1px solid var(--line)", borderRadius: 10, background: "#fff" }}>
    <iframe title={title} sandbox="allow-scripts" srcDoc={doc} tabIndex={-1} loading="lazy" style={{ position: "absolute", top: 0, left: 0, width: 1280, height: h / s, border: 0, transform: `scale(${s})`, transformOrigin: "top left", pointerEvents: "none" }} />
  </div>);
}
