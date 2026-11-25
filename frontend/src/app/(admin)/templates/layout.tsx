"use client";
import { useEffect } from "react";
import "./market.css";

/** Smooth scrolling (Lenis) for the marketplace only. If the library is missing or the person prefers less motion, normal scrolling is used. */
export default function MarketLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, stop = () => {};
    import("lenis").then(({ default: Lenis }) => {
      const l = new Lenis({ duration: 1.05, smoothWheel: true }); const tick = (t: number) => { l.raf(t); raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick); stop = () => l.destroy();
    }).catch(() => {});
    return () => { cancelAnimationFrame(raf); stop(); };
  }, []);
  return <>{children}</>;
}
