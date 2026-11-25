"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Sparkles, LayoutTemplate, Trash2 } from "lucide-react";
import { api, fmt, useToast } from "@/components/ui";

type Row = { id: string; name: string; kind: string; template: string; websiteId: string | null; updatedAt: string; pages: number };

/** Websites being built here, before they are connected to GitHub. */
export default function Drafts() {
  const [rows, setRows] = useState<Row[] | null>(null); const { toast, el } = useToast();
  const load = useCallback(() => api("/api/v1/admin/drafts").then(setRows).catch((e) => toast(e.message, true)), []); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  return (<>
    <div className="head"><div><h1>Drafts</h1><p>Build and change a website here first. Connect GitHub and publish only when you are happy.</p></div>
      <div style={{ display: "flex", gap: 8 }}><Link className="btn" href="/templates"><LayoutTemplate size={15} /> From a template</Link><Link className="btn dark" href="/ai"><Sparkles size={15} /> With AI</Link></div></div>
    {!rows ? <div className="skel" aria-busy="true"><div /><div /></div> : !rows.length ? <div className="empty">No drafts yet. Start one from a template or with AI.</div> :
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 16 }}>{rows.map((r) => (
        <div className="card" key={r.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <small className="mut">{r.kind === "ai" ? "Made with AI" : `Template · ${r.template}`}</small><b style={{ fontSize: 18 }}>{r.name}</b>
          <small className="mut">{r.pages} files · updated {fmt(r.updatedAt)}</small>
          {r.websiteId && <small style={{ color: "#15803d" }}>Published as a website</small>}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}><Link className="btn sm dark" href={`/drafts/${r.id}`}>Open</Link>
            <button className="icon-btn danger-ic" aria-label={`Delete ${r.name}`} title="Delete draft" onClick={async () => { if (!confirm(`Delete the draft “${r.name}”?`)) return; try { await api(`/api/v1/admin/drafts/${r.id}`, { method: "DELETE" }); toast("Draft deleted"); load(); } catch (e) { toast((e as Error).message, true); } }}><Trash2 size={15} /></button></div>
        </div>))}</div>}
    {el}</>);
}
