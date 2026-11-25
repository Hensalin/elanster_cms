"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Maximize2 } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { srcName, type Ref } from "@/lib/gallery";
import { LivePreview } from "./LivePreview";
import { FullPreview } from "./FullPreview";

type Group = { key: string; label: string; count: number };
type Res = { items: Ref[]; total: number; all: number; groups: Group[] };

function RefCard({ r, onFull }: { r: Ref; onFull: (r: Ref) => void }) {
  // Clicking the card shows the live website inside the CMS (the full-screen view); nothing opens in another tab.
  return (<div className="mk-card">
    <div role="button" tabIndex={0} onClick={() => onFull(r)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFull(r); } }} style={{ display: "block", width: "100%", cursor: "pointer", color: "inherit" }} aria-label={`Show ${r.name} live website`}>
      <div style={{ position: "relative" }}><LivePreview r={r} /><span className="mk-badges"><span className="mk-badge">{r.categoryLabels[0] ?? srcName(r)}</span></span></div>
      <div className="mk-meta"><div><b>{r.name}</b><small>{r.creator ?? srcName(r)}{r.categoryLabels.length ? ` · ${r.categoryLabels.join(", ")}` : ""}</small></div></div></div>
    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
      <button className="btn sm" onClick={() => onFull(r)}><Maximize2 size={13} /> Full screen</button>
      <Link className="btn sm dark" href={`/inspiration/${r.slug}/redesign`}>Use as Design Reference</Link>
      <Link className="btn sm" href={`/inspiration/${r.slug}`}>Details</Link></div></div>);
}

/** All Framer and Webflow designs together, divided into categories. "All" shows a section per category; a chip shows one category.
    `q` is the search text, owned by the page (shown at the top right of the hero) so the gallery itself stays controlled. */
export function RefGallery({ q }: { q: string }) {
  const { toast, el } = useToast(); const [dq, setDq] = useState(q); const [cat, setCat] = useState("");
  const [res, setRes] = useState<Res | null>(null); const [full, setFull] = useState<Ref | null>(null); const [limit, setLimit] = useState(48);
  useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { api(`/api/v1/admin/inspiration?${new URLSearchParams({ q: dq, category: cat })}`).then(setRes).catch((e) => toast(e.message, true)); }, [dq, cat]); // eslint-disable-line
  useEffect(() => setLimit(48), [dq, cat]); // eslint-disable-line react-hooks/set-state-in-effect
  // each design appears once, in its first category; designs Framer did not categorise go to "More designs"
  const sections = useMemo(() => {
    if (!res || cat) return [];
    const by = new Map<string, Ref[]>(); for (const g of res.groups) by.set(g.key, []); by.set("", []);
    for (const r of res.items) { const k = r.categories.find((c) => by.has(c)) ?? ""; by.get(k)!.push(r); }
    return [...res.groups.map((g) => ({ key: g.key, label: g.label, items: by.get(g.key)! })), { key: "", label: "More designs", items: by.get("")! }].filter((s) => s.items.length);
  }, [res, cat]);
  const top = (k: string) => { setCat(k); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return (<>
    <div className="mk-chips" style={{ margin: "0 0 18px" }} role="group" aria-label="Category">
      <button className={"mk-chip" + (!cat ? " on" : "")} aria-pressed={!cat} onClick={() => setCat("")}>All ({res?.all ?? "…"})</button>
      {res?.groups.filter((g) => g.count).map((g) => <button key={g.key} className={"mk-chip" + (cat === g.key ? " on" : "")} aria-pressed={cat === g.key} onClick={() => setCat(g.key)}>{g.label} ({g.count})</button>)}
    </div>
    {res && !res.items.length && <div className="mk-empty">No match.</div>}
    {cat ? <><p className="mk-count" role="status">{res ? `${res.total} designs` : ""}</p>
        <div className="mk-grid three">{res?.items.slice(0, limit).map((r) => <RefCard key={r.slug} r={r} onFull={setFull} />)}</div>
        {res && res.items.length > limit && <div className="mk-pager"><button className="btn" onClick={() => setLimit((n) => n + 48)}>Show more ({res.items.length - limit} more)</button></div>}</>
      : sections.map((s) => (<section key={s.label} className="mk-sec">
        <div className="mk-sec-head"><div><h2>{s.label}</h2><p>{s.items.length} {s.items.length === 1 ? "design" : "designs"}</p></div>
          {s.key && s.items.length > 6 && <button className="mk-link" onClick={() => top(s.key)}>See all {s.label}</button>}</div>
        <div className="mk-grid three">{s.items.slice(0, s.key ? 6 : 9).map((r) => <RefCard key={r.slug} r={r} onFull={setFull} />)}</div>
      </section>))}
    {full && <FullPreview r={full} onClose={() => setFull(null)} />}{el}</>);
}
