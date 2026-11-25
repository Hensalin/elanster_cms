"use client";
import { useEffect, useState } from "react";
import { LayoutTemplate, Plus } from "lucide-react";
import { api, useToast } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

type Variant = { id: string; name: string; description: string };
type SectionType = { key: string; label: string; variants: Variant[] };

/** Add a ready-made section to the page you're previewing — 5 style options per type (docs/ai-editor-roadmap.md §7).
    Each one lands just before </main> on that page; the text editor above can then personalise its placeholder copy. */
export function AddSection({ draftId, activePath, onAdded }: { draftId: string; activePath: string; onAdded: (files: DFile[], textFields: DraftFields) => void }) {
  const { toast, el } = useToast();
  const [types, setTypes] = useState<SectionType[] | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState("");
  useEffect(() => { api(`/api/v1/admin/drafts/${draftId}/sections`).then((r) => { setTypes(r.types); setType(r.types[0]?.key ?? null); }).catch((e) => setErr(e.message)); }, [draftId]);

  const add = async (variant: string) => {
    setErr(""); setBusy(variant);
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/sections`, { method: "PUT", body: { file: activePath, type, variant } });
      onAdded(r.files, r.textFields); toast("Section added — personalise its text above"); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  if (!types) return null;
  const cur = types.find((t) => t.key === type);
  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><LayoutTemplate size={16} /> Add a section</h2>
    <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>Adds to <b>{activePath}</b>. Pick a style, then personalise its text with the editor above.</p>
    <div className="mk-chips" style={{ marginTop: 0, marginBottom: 14 }}>{types.map((t) => <button type="button" key={t.key} className={"mk-chip" + (type === t.key ? " on" : "")} aria-pressed={type === t.key} onClick={() => setType(t.key)}>{t.label}</button>)}</div>
    <div style={{ display: "grid", gap: 10 }}>
      {cur?.variants.map((v) => (<div key={v.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px" }}>
        <div style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{v.name}</b><div className="mut" style={{ fontSize: 12.5 }}>{v.description}</div></div>
        <button type="button" className="btn sm" disabled={!!busy} onClick={() => add(v.id)}><Plus size={13} /> {busy === v.id ? "Adding…" : "Add"}</button>
      </div>))}
    </div>
    {err && <p className="err-text" role="alert">{err}</p>}{el}
  </div>);
}
