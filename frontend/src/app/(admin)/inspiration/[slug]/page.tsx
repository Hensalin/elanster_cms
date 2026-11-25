"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Maximize2, Sparkles } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { srcName, type Analysis, type Ref } from "@/lib/gallery";
import { LivePreview } from "@/components/inspiration/LivePreview";
import { FullPreview } from "@/components/inspiration/FullPreview";
import { CloneSite } from "@/components/inspiration/CloneSite";
import "../../templates/market.css";

const LABELS: [keyof Analysis, string][] = [["overview", "Overview"], ["layout", "Layout observations"], ["hero", "Hero structure"], ["navigation", "Navigation"], ["typography", "Typography observations"], ["colour", "Colour observations"],
  ["spacing", "Spacing"], ["cards", "Card styles"], ["sections", "Section arrangement"], ["animation", "Animation observations"], ["responsive", "Responsive structure"]];

export default function Reference({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params); const { toast, el } = useToast();
  const [r, setR] = useState<(Ref & { analysis: Analysis | null; aiReady: boolean }) | null>(null); const [busy, setBusy] = useState(false); const [full, setFull] = useState(false);
  useEffect(() => { api(`/api/v1/admin/inspiration/${slug}`).then(setR).catch((e) => toast(e.message, true)); }, [slug]); // eslint-disable-line
  if (!r) return <div className="mk">{el}<div className="skel" aria-busy="true"><div /><div /></div></div>;
  const analyse = async () => { setBusy(true); try { const x = await api(`/api/v1/admin/inspiration/${slug}/analyze`, { method: "POST" }); setR({ ...r, analysis: x.analysis }); } catch (e) { toast((e as Error).message, true); } finally { setBusy(false); } };
  const a = r.analysis && Object.keys(r.analysis).length ? r.analysis : null;
  return (<div className="mk">
    <Link className="mk-link" href="/templates" style={{ display: "inline-block", margin: "6px 0 18px" }}><ArrowLeft size={14} style={{ verticalAlign: -2 }} /> Templates</Link>
    <span className="mk-eyebrow" style={{ display: "block" }}>{r.sourceLabel ?? `${srcName(r)} Marketplace`}{r.categoryLabels.length ? ` · ${r.categoryLabels.join(" · ")}` : ""}</span>
    <h1 style={{ fontSize: "clamp(2rem,4.4vw,3.4rem)", margin: "12px 0 8px" }}>{r.name}</h1>
    <p style={{ color: "var(--muted)", margin: "0 0 26px" }}>{r.creator ? `By ${r.creator}` : "Creator not captured"} · {r.description}</p>
    <div className="mk-detail">
      <div>
        <button type="button" onClick={() => setFull(true)} style={{ all: "unset", display: "block", width: "100%", cursor: "zoom-in" }} aria-label="Open full screen preview"><LivePreview r={r} big /></button>
        <button className="btn" style={{ marginTop: 10 }} onClick={() => setFull(true)}><Maximize2 size={15} /> Full screen preview</button>
        <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 8 }}>This is the creator&rsquo;s own public preview, shown live from their site. {r.preview ? <>Use <a href={r.preview} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Open live demo</a> to see the original in a new tab.</> : "If it stays blank, the creator&rsquo;s site does not allow framing: use the original listing link."}</p>
        <h2 style={{ margin: "30px 0 10px", fontSize: "1.5rem" }}>Design observations</h2>
        {a ? <>{LABELS.map(([k, l]) => <div key={k} style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}><b>{l}</b><p style={{ margin: "4px 0 0", color: "var(--muted)" }}>{a[k]}</p></div>)}
          <p style={{ fontSize: 13, color: "var(--muted)" }}>{a.basis || "Written by AI from the reference's public page (text and CSS), not from a screenshot. It may be incomplete."}</p></>
          : <div className="card"><p style={{ marginTop: 0 }}>No observations yet. The AI can read the reference&rsquo;s public page and describe its layout, typography, colour, spacing and animation. It never copies anything.</p>
            <button className="btn dark" disabled={busy || !r.aiReady} onClick={analyse}><Sparkles size={15} /> {busy ? "Reading the page…" : "Analyse design with AI"}</button>
            {!r.aiReady && <p className="err-text">The AI is not connected yet. Add ANTHROPIC_API_KEY to the backend settings.</p>}</div>}
      </div>
      <aside className="mk-buy">
        <CloneSite slug={r.slug} name={r.name} hasDemo={!!r.preview} />
        <Link className="btn" href={`/inspiration/${r.slug}/redesign`}><Sparkles size={15} /> Use as Design Reference</Link>
        {r.preview && <a className="btn" href={r.preview} target="_blank" rel="noopener noreferrer">Open live demo ↗</a>}
        <button className="btn" onClick={() => setFull(true)}><Maximize2 size={15} /> Full screen preview</button>
        <dl className="mk-dl"><dt>Creator</dt><dd>{r.creator ?? "Not captured"}</dd><dt>Category</dt><dd>{r.categoryLabels.join(", ") || "Not categorised"}</dd><dt>Status</dt><dd>{r.status}</dd></dl>
        <small className="mut">Template, name and design belong to their creator. This library uses it as inspiration for new, original work.</small>
      </aside></div>{full && <FullPreview r={r} onClose={() => setFull(false)} />}{el}</div>);
}
