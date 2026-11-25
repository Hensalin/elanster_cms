"use client";
import { useEffect, type RefObject } from "react";

/** Soft entrance for cards (GSAP). Runs when the list changes; skipped for people who prefer less motion or if GSAP is not installed. */
export function useReveal(ref: RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    if (!ref.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true; const items = ref.current.querySelectorAll("[data-reveal]"); if (!items.length) return;
    import("gsap").then(({ gsap }) => { if (alive) gsap.fromTo(items, { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: .55, ease: "power3.out", stagger: .035, clearProps: "transform,opacity" }); }).catch(() => {});
    return () => { alive = false; };
  }, [key]); // eslint-disable-line
}
