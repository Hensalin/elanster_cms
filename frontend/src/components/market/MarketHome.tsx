"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { pretty, type Card, type Home } from "@/lib/gallery";
import { TemplateCard, QuickPreview } from "./TemplateCard";
import { Thumb } from "./Thumb";
import { useReveal } from "./useReveal";
import type { Filters } from "./Browse";

const Row = ({ title, sub, items, onAll, onQuick }: { title: string; sub: string; items: Card[]; onAll: () => void; onQuick: (t: Card) => void }) => {
  const ref = useRef<HTMLDivElement>(null); useReveal(ref, items.length);
  if (!items.length) return null;
  return (<section className="mk-sec"><div className="mk-sec-head"><div><h2>{title}</h2><p>{sub}</p></div><button className="mk-link" onClick={onAll}>See all</button></div>
    <div className="mk-grid" ref={ref}>{items.slice(0, 8).map((t) => <TemplateCard key={t.slug} t={t} onQuick={onQuick} />)}</div></section>);
};

/** Marketplace home. Every section is a slice of the real catalogue returned by the server. */
export function MarketHome({ go }: { go: (f: Filters) => void }) {
  const { toast, el } = useToast(); const [h, setH] = useState<Home | null>(null); const [q, setQ] = useState(""); const [quick, setQuick] = useState<Card | null>(null);
  const hero = useRef<HTMLDivElement>(null);
  useEffect(() => { api("/api/v1/admin/templates/home").then(setH).catch((e) => toast(e.message, true)); }, []); // eslint-disable-line
  useEffect(() => {
    if (!hero.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("gsap").then(({ gsap }) => gsap.from(hero.current!.children, { y: 28, opacity: 0, duration: .8, ease: "power3.out", stagger: .09 })).catch(() => {});
  }, []);
  const top = h?.categories.slice(0, 8) ?? [];
  return (<div className="mk">
    <div className="mk-hero" ref={hero}>
      <span className="mk-eyebrow">Template marketplace</span>
      <h1>Websites worth starting from.</h1>
      <p>{h ? `${h.total.toLocaleString()} original HTML, CSS and JavaScript templates across ${h.categories.length} categories.` : "Loading the catalogue…"} Preview them live, customise in the editor, download the source or publish.</p>
      <form className="mk-search" role="search" onSubmit={(e) => { e.preventDefault(); go({ q }); }}><Search size={20} aria-hidden />
        <label className="sr-only" style={{ position: "absolute", left: -9999 }} htmlFor="mk-q">Search templates</label>
        <input id="mk-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: cafe, dark, portfolio, church…" /><button>Search</button></form>
      <div className="mk-chips">{top.map((c) => <button key={c.slug} className="mk-chip" onClick={() => go({ category: c.slug })}>{pretty(c.slug)}</button>)}</div>
    </div>
    {!h ? <div className="skel" aria-busy="true"><div /><div /><div /></div> : <>
      <div className="mk-stats"><div><b>{h.total.toLocaleString()}</b><span>Templates</span></div><div><b>{h.categories.length}</b><span>Categories</span></div><div><b>{h.free.toLocaleString()}</b><span>Free</span></div><div><b>{h.premium.toLocaleString()}</b><span>Premium</span></div></div>
      <Row title="Trending" sub="What people are opening right now." items={h.trending} onAll={() => go({ sort: "trending" })} onQuick={setQuick} />
      <Row title="Popular" sub="The most used designs." items={h.popular} onAll={() => go({ sort: "best" })} onQuick={setQuick} />
      <Row title="Recently added" sub="Fresh designs." items={h.recent} onAll={() => go({ sort: "recent" })} onQuick={setQuick} />
      <Row title="Free collection" sub="Start without spending anything." items={h.freeList} onAll={() => go({ price: "free" })} onQuick={setQuick} />
      <Row title="Premium collection" sub="Richer layouts with more sections." items={h.premiumList} onAll={() => go({ price: "paid" })} onQuick={setQuick} />
      <section className="mk-sec"><div className="mk-sec-head"><div><h2>Browse by category</h2><p>{h.categories.length} categories, counted from the catalogue.</p></div></div>
        <div className="mk-cats">{h.categories.map((c) => <Link key={c.slug} href={`/templates/c/${c.slug}`} className="mk-cat"><Thumb slug={c.sample} name={pretty(c.slug)} /><div className="t"><b>{pretty(c.slug)}</b><small>{c.count} templates</small></div></Link>)}</div></section>
      <section className="mk-sec"><div className="mk-sec-head"><div><h2>Creators</h2><p>Who made the templates.</p></div></div>
        <div className="mk-creators">{h.creators.map((c) => <div key={c.name} className="mk-creator"><i aria-hidden>{c.name[0]}</i><div><b>{c.name}</b><br /><small className="mut">{c.count} templates · {c.categories} categories</small></div></div>)}</div></section></>}
    {quick && <QuickPreview t={quick} onClose={() => setQuick(null)} />}{el}
  </div>);
}
