"use client";
import { useCallback, useEffect, useState } from "react";
import { History, Redo2, Undo2 } from "lucide-react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

type Version = { seq: number; label: string; at: string };
type Hist = { versions: Version[]; cursor: number; canUndo: boolean; canRedo: boolean };

const when = (iso: string) => { const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };

/** Undo, redo and restore for an AI draft. Every change (text, picture, vector, section, AI change) is a saved version, and the
    draft remembers which one it is on. Moving between versions never deletes any of them; a new change after an undo replaces
    the steps that were undone. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Y) work whenever you are not typing in a field. */
export function DraftHistory({ draftId, files, onMoved }: { draftId: string; files: DFile[]; onMoved: (files: DFile[], textFields: DraftFields) => void }) {
  const [h, setH] = useState<Hist | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [all, setAll] = useState(false);
  const load = useCallback(() => api(`/api/v1/admin/drafts/${draftId}/history`).then(setH).catch(() => { /* history is optional: the editor works without it */ }), [draftId]);
  useEffect(() => { load(); }, [load, files]);

  const go = useCallback(async (body: { action: "undo" | "redo" } | { action: "restore"; seq: number }) => {
    if (busy) return; setBusy(true); setErr("");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/history`, { method: "POST", body }); onMoved(r.files, r.textFields); setH(r.history); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [busy, draftId, onMoved]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey && h?.canUndo) { e.preventDefault(); go({ action: "undo" }); }
      else if ((key === "y" || (key === "z" && e.shiftKey)) && h?.canRedo) { e.preventDefault(); go({ action: "redo" }); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [h, go]);

  const list = h ? [...h.versions].reverse() : [];
  const shown = all ? list : list.slice(0, 6);
  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><History size={16} /> History</h2>
    <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
      <button type="button" className="btn sm" disabled={busy || !h?.canUndo} onClick={() => go({ action: "undo" })} aria-keyshortcuts="Control+Z"><Undo2 size={13} /> Undo</button>
      <button type="button" className="btn sm" disabled={busy || !h?.canRedo} onClick={() => go({ action: "redo" })} aria-keyshortcuts="Control+Y"><Redo2 size={13} /> Redo</button>
    </div>
    {!h?.versions.length ? <p className="mut" style={{ margin: 0, fontSize: 13 }}>Changes you make are saved here, so you can go back to any of them.</p> :
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 4 }} aria-label="Saved versions, newest first">
        {shown.map((v) => (<li key={v.seq} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13, padding: "5px 8px", borderRadius: 8, background: v.seq === h.cursor ? "var(--soft, #f3f4f6)" : undefined }}>
          <span style={{ minWidth: 0 }}><span style={{ fontWeight: v.seq === h.cursor ? 650 : 400 }}>{v.label}</span> <span className="mut">· {when(v.at)}</span></span>
          {v.seq === h.cursor ? <small className="mut">Current</small> : <button type="button" className="btn sm" disabled={busy} onClick={() => go({ action: "restore", seq: v.seq })}>Restore</button>}
        </li>))}
      </ol>}
    {list.length > 6 && <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => setAll((x) => !x)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
    {err && <p className="err-text" role="alert" style={{ marginBottom: 0 }}>{err}</p>}
  </div>);
}
