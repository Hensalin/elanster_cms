"use client";
import { useEffect, useState } from "react";
import { Palette } from "lucide-react";
import { api } from "@/components/ui";
import { Thumb } from "@/components/Thumb";
import type { DFile } from "@/components/DraftPreview";
import { previewDoc } from "@/components/stylePreview";
import type { DraftFields } from "@/components/DraftTextEditor";

type Sec = { index: number; tag: string; label: string; kind: string };
type Variant = { key: "B" | "C" | "D"; name: string; html: string; css: string; scope: string; kept: number };
type Result = { section: { index: number; label: string; kind: string; start: number; end: number; hash: string }; variants: Variant[] };


/** "4 styles per section": pick a block of the page, the AI designs 3 other layouts for it (one AI call), you compare all four
    on your real page and pick one. The choice is saved like any change, so History can undo it. */
export function DraftStyles({ draftId, files, page, secs, onApplied, autoRun }: { draftId: string; files: DFile[]; page: string; secs: Sec[] | null; onApplied: (files: DFile[], textFields: DraftFields) => void; autoRun?: number }) {
  const [pick, setIdx] = useState(autoRun ?? 0);
  const idx = Math.min(pick, Math.max(0, (secs?.length ?? 1) - 1));
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [res, setRes] = useState<Result | null>(null);

  const generate = async (index: number = idx) => {
    setErr(""); setBusy("The AI is designing 3 other styles for this section. This takes about a minute…");
    try { setRes(await api(`/api/v1/admin/drafts/${draftId}/styles`, { method: "POST", body: { action: "generate", page, index } })); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };
  // Started from the editor panel's "Show 4 styles" for the selected section: the page gives this component a new key each time, so this runs once per click.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { if (autoRun !== undefined) void generate(autoRun); }, []);
  const apply = async (v: Variant) => {
    if (!res) return; setBusy("Saving…"); setErr("");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/styles`, { method: "POST", body: { action: "apply", page, index: res.section.index, hash: res.section.hash, variant: { key: v.key, html: v.html, css: v.css, scope: v.scope } } });
      onApplied(r.files, r.textFields); setRes(null); }
    catch (e) { setErr((e as Error).message); setRes(null); } finally { setBusy(""); }
  };

  useEffect(() => { if (!res) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setRes(null); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [res]);

  const original = res ? (files.find((f) => f.path === page)?.content.slice(res.section.start, res.section.end) ?? "") : "";
  const cells = res ? [{ key: "A", name: "Current style", html: original, css: "", kept: 100, v: null as Variant | null }, ...res.variants.map((v) => ({ key: v.key as string, name: v.name, html: v.html, css: v.css, kept: v.kept, v }))] : [];
  return (<div className={autoRun !== undefined ? undefined : "card"}>
    {autoRun === undefined && <>
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><Palette size={16} /> Section styles</h2>
    <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>Pick a part of <b>{page}</b>. The AI designs 3 other layouts for it, and you compare all 4 on your page. One AI request; undo is in History.</p>
    {!secs ? <p className="mut" style={{ margin: 0, fontSize: 13 }}>Reading the page…</p> : !secs.length ? <p className="mut" style={{ margin: 0, fontSize: 13 }}>No separate sections were found on this page.</p> : <>
      <div className="field"><label htmlFor="sv-sec">Section</label>
        <select id="sv-sec" value={idx} onChange={(e) => setIdx(Number(e.target.value))}>{secs.map((s) => <option key={s.index} value={s.index}>{s.label} ({s.kind === "generic" ? s.tag : s.kind})</option>)}</select></div>
      <button type="button" className="btn" disabled={!!busy} onClick={() => generate()}>Show 4 styles</button></>}
    </>}
    {busy && <p role="status" style={{ marginBottom: 0, fontSize: 13 }}>{busy}</p>}
    {err && <p className="err-text" role="alert" style={{ marginBottom: 0 }}>{err}</p>}
    {res && <div role="dialog" aria-modal="true" aria-labelledby="sv-h" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 50, overflow: "auto", padding: 16 }} onClick={(e) => { if (e.target === e.currentTarget) setRes(null); }}>
      <div className="card" style={{ maxWidth: 1180, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 id="sv-h" style={{ margin: 0 }}>4 styles for &ldquo;{res.section.label}&rdquo;</h2>
          <button type="button" className="btn sm" onClick={() => setRes(null)} autoFocus>Close</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 480px), 1fr))", gap: 16, marginTop: 14 }}>
          {cells.map((c) => (<div key={c.key}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
              <b>{c.key} <span style={{ fontWeight: 400 }} className="mut">· {c.name}</span></b>
              {c.kept < 90 && <small className="mut" title="Some of the original words were changed or left out">Changes some text ({c.kept}% kept)</small>}
            </div>
            <Thumb title={`Style ${c.key}`} doc={previewDoc(files, page, res, c.html, c.css)} />
            <div style={{ marginTop: 8 }}>{c.v ? <button type="button" className="btn dark sm" disabled={!!busy} onClick={() => apply(c.v!)}>Use style {c.key}</button> : <button type="button" className="btn sm" onClick={() => setRes(null)}>Keep current</button>}</div>
          </div>))}
        </div>
        {res.variants.length < 3 && <p className="mut" style={{ fontSize: 13, marginBottom: 0 }}>Only {res.variants.length} of 3 new styles passed the safety checks. Press Show 4 styles again for more.</p>}
      </div>
    </div>}
  </div>);
}
