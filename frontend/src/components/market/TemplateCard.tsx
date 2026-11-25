"use client";
import Link from "next/link";
import { Thumb } from "./Thumb";
import { pretty, priceText, type Card } from "@/lib/gallery";

export function TemplateCard({ t, onQuick }: { t: Card; onQuick: (t: Card) => void }) {
  return (<div className="mk-card" data-reveal>
    <Link href={`/templates/${t.slug}`} aria-label={`${t.name}, ${priceText(t.price)}`} style={{ display: "block" }}>
      <Thumb slug={t.slug} name={t.name}>
        <div className="mk-badges"><span className={"mk-badge" + (t.price ? "" : " free")}>{t.price ? "Premium" : "Free"}</span></div>
        <button type="button" className="mk-quick" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onQuick(t); }}>Quick preview</button>
      </Thumb>
      <div className="mk-meta"><div><b>{t.name}</b><small>{t.creator} · {pretty(t.category)}</small></div><span className="mk-price">{priceText(t.price)}</span></div>
    </Link>
  </div>);
}

export function QuickPreview({ t, onClose }: { t: Card; onClose: () => void }) {
  useEffectEsc(onClose);
  return (<div className="mk-modal" role="dialog" aria-modal="true" aria-label={`${t.name} quick preview`} onClick={onClose}><div onClick={(e) => e.stopPropagation()}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <div><b style={{ fontSize: 18 }}>{t.name}</b><br /><small className="mut">{t.creator} · {pretty(t.category)} · {priceText(t.price)}</small></div>
      <div style={{ display: "flex", gap: 8 }}><Link className="btn dark" href={`/templates/${t.slug}`}>Open details</Link><button className="btn" onClick={onClose}>Close</button></div></div>
    <iframe src={`/api/v1/admin/templates/preview/${t.slug}/index.html`} title={`${t.name} preview`} />
  </div></div>);
}
import { useEffect } from "react";
function useEffectEsc(fn: () => void) { useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && fn(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [fn]); }
