"use client";
import type { Ref } from "@/lib/gallery";

/** A neutral placeholder: preview images belong to their creators, so none is shown. The original listing is one click away. */
export function Placeholder({ r, big }: { r: Ref; big?: boolean }) {
  return (<div className="mk-thumb" style={{ display: "grid", placeItems: "center", aspectRatio: big ? "16 / 9" : undefined }} aria-hidden>
    <div style={{ textAlign: "center", color: "var(--muted)" }}><div style={{ fontSize: big ? 56 : 34, fontWeight: 700, letterSpacing: "-.04em", color: "var(--ink)", opacity: .75 }}>{r.name.slice(0, 2)}</div><small>Preview on the original listing</small></div>
  </div>);
}

