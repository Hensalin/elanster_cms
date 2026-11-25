"use client";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { pretty, type Card } from "@/lib/gallery";
import { TemplateCard, QuickPreview } from "./TemplateCard";
import { useReveal } from "./useReveal";

type Res = { total: number; items: Card[]; categories: Record<string, number>; styles: Record<string, number>; overall: number };
export type Filters = { q?: string; category?: string; price?: string; sort?: string };
const SORTS: [string, string][] = [["trending", "Trending"], ["best", "Popular"], ["recent", "Newest"], ["name", "Name A–Z"], ["price-low", "Price: low to high"], ["price-high", "Price: high to low"]];

/** The browsing view: search, filters, sorting and pages of 24, all from the real catalogue through the server. */
export function Browse({ initial = {}, title, intro, lockCategory }: { initial?: Filters; title?: string; intro?: string; lockCategory?: boolean }) {
  const { toast, el } = useToast(); const grid = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(initial.q ?? ""); const [dq, setDq] = useState(initial.q ?? ""); const [category, setCategory] = useState(initial.category ?? "");
  const [style, setStyle] = useState(""); const [price, setPrice] = useState(initial.price ?? "all"); const [sort, setSort] = useState(initial.sort ?? "trending");
  const [page, setPage] = useState(1); const [res, setRes] = useState<Res | null>(null); const [busy, setBusy] = useState(false); const [quick, setQuick] = useState<Card | null>(null);
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let live = true; setBusy(true);
    api(`/api/v1/admin/templates?${new URLSearchParams({ q: dq, category, style, price, sort, page: String(page), limit: "24" })}`)
      .then((r) => live && setRes(r)).catch((e) => toast(e.message, true)).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [dq, category, style, price, sort, page]); // eslint-disable-line
  useReveal(grid, res?.items.map((i) => i.slug).join());
  const set = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(1); };
  const pages = res ? Math.max(1, Math.ceil(res.total / 24)) : 1;
  return (<div className="mk">
    {title && <div className="mk-hero" style={{ paddingBottom: 18 }}><span className="mk-eyebrow">Category</span><h1 style={{ fontSize: "clamp(2.2rem,5vw,3.8rem)" }}>{title}</h1>{intro && <p>{intro}</p>}</div>}
    <div className="mk-bar">
      <label className="mk-search"><Search size={17} aria-hidden /><span className="sr-only" style={{ position: "absolute", left: -9999 }}>Search templates</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, category, creator or style" /></label>
      <select className="mk-sel" aria-label="Sort" value={sort} onChange={(e) => set(setSort)(e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select className="mk-sel" aria-label="Style" value={style} onChange={(e) => set(setStyle)(e.target.value)}><option value="">All styles</option>{Object.entries(res?.styles ?? {}).sort().map(([s, n]) => <option key={s} value={s}>{pretty(s)} ({n})</option>)}</select>
    </div>
    <div className="mk-layout">
      <nav className="mk-side" aria-label="Filters">
        <h4>Price</h4>{([["all", "All"], ["free", "Free"], ["paid", "Premium"]] as const).map(([v, l]) => <button key={v} className={price === v ? "on" : ""} aria-pressed={price === v} onClick={() => set(setPrice)(v)}>{l}</button>)}
        {!lockCategory && <><h4>Categories</h4>
          <button className={!category ? "on" : ""} aria-pressed={!category} onClick={() => set(setCategory)("")}>All <span>{res ? Object.values(res.categories).reduce((a, b) => a + b, 0) : ""}</span></button>
          {Object.entries(res?.categories ?? {}).sort().map(([c, n]) => <button key={c} className={category === c ? "on" : ""} aria-pressed={category === c} onClick={() => set(setCategory)(c)}>{pretty(c)} <span>{n}</span></button>)}</>}
      </nav>
      <div style={{ opacity: busy ? .55 : 1, transition: "opacity .2s" }} aria-busy={busy}>
        <p className="mk-count" role="status">{res ? `${res.total.toLocaleString()} ${res.total === 1 ? "template" : "templates"}` : "Loading…"}</p>
        {res && !res.items.length ? <div className="mk-empty">No templates match. Try fewer words or clear a filter.</div> :
          <div className="mk-grid three" ref={grid}>{(res?.items ?? []).map((t) => <TemplateCard key={t.slug} t={t} onQuick={setQuick} />)}</div>}
        {res && pages > 1 && <div className="mk-pager"><button className="btn" disabled={page <= 1} onClick={() => { setPage(page - 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Previous</button>
          <span>Page {page} of {pages}</span><button className="btn" disabled={page >= pages} onClick={() => { setPage(page + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Next</button></div>}
      </div>
    </div>
    {quick && <QuickPreview t={quick} onClose={() => setQuick(null)} />}{el}
  </div>);
}
