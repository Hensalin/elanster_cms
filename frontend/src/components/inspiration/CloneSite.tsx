"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, X } from "lucide-react";
import { api } from "@/components/ui";

/** Copies a reference's public demo into a normal editable draft: same layout, your content. Nothing is published here. */
export function CloneSite({ slug, name, hasDemo }: { slug: string; name: string; hasDemo: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false); const [value, setValue] = useState(`${name} — my version`.slice(0, 80));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  const create = async () => {
    if (value.trim().length < 2 || busy) return;
    setBusy(true); setErr("");
    try {
      const r = await api<{ id: string; pages: number; assets: number }>(`/api/v1/admin/inspiration/${slug}/clone`, { method: "POST", body: { name: value.trim() } });
      router.push(`/drafts/${r.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (<>
    <button type="button" className="btn dark" disabled={!hasDemo} title={hasDemo ? "Copy the public demo into an editable draft" : "This reference has no public demo address"} onClick={() => { setErr(""); setOpen(true); }}>
      <Copy size={15} /> Clone this site
    </button>
    {open && <div role="dialog" aria-modal="true" aria-labelledby="clone-h" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 210, display: "grid", placeItems: "center", padding: 16 }} onClick={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}>
      <div className="card" style={{ width: "min(480px, 100%)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><h2 id="clone-h" style={{ margin: 0 }}>Copy this site into a draft</h2>
          <button className="btn sm" style={{ marginLeft: "auto" }} onClick={() => setOpen(false)} disabled={busy} aria-label="Close"><X size={14} /></button></div>
        <p className="mut" style={{ fontSize: 13, lineHeight: 1.6 }}>The creator&rsquo;s public demo is copied into a new draft: same layout, colours, pictures and words. In the draft you can click any word, picture or section and replace it with your own. Nothing is published until the last step.</p>
        <p className="mut" style={{ fontSize: 12.5 }}>Only copy a design you have the right to reuse. Otherwise choose <b>Use as Design Reference</b> for a new original design.</p>
        <div className="field"><label htmlFor="clone-name">Draft name</label><input id="clone-name" value={value} autoFocus maxLength={80} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void create(); } }} /></div>
        {err && <p className="err-text" role="alert">{err}</p>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
          <button type="button" className="btn" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="btn dark" disabled={busy || value.trim().length < 2} onClick={() => void create()}>{busy ? "Copying the demo…" : "Copy into draft"}</button>
        </div>
        {busy && <p className="mut" style={{ fontSize: 12.5, marginBottom: 0 }}>Reading pages, styles and pictures. This can take a minute.</p>}
      </div>
    </div>}
  </>);
}
