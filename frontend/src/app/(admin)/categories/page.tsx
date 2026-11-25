"use client";
import { useEffect, useState } from "react";
import { Plus, Tags, Trash2 } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { useSite } from "@/components/site";

type C = { id: string; name: string; slug: string; color: string };
type W = { id: string; name: string };
const COLORS = ["", "orange", "blue", "lime", "pink"];
const label = (k: string) => (k ? k[0].toUpperCase() + k.slice(1) : "Automatic");
export default function Categories() {
  const [site, choose] = useSite(); const { toast, el } = useToast(); const [sites, setSites] = useState<W[]>([]); const [rows, setRows] = useState<C[] | null>(null); const [name, setName] = useState("");
  useEffect(() => { api<W[]>("/api/v1/admin/websites").then((w) => { setSites(w); if (!site && w[0]) choose(w[0].id); }); }, []); // eslint-disable-line
  const load = () => site && api<C[]>(`/api/v1/admin/categories?website=${site}`).then(setRows).catch((e) => toast(e.message, true));
  useEffect(() => { setRows(null); load(); }, [site]); // eslint-disable-line
  const add = async (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) { toast("Write a name for the new category first", true); return; } try { await api("/api/v1/admin/categories", { method: "POST", body: { websiteId: site, name } }); setName(""); toast("Category added"); load(); } catch (x) { toast((x as Error).message, true); } };
  const patch = async (c: C, body: Partial<C>) => { try { await api(`/api/v1/admin/categories/${c.id}`, { method: "PATCH", body }); toast("Saved"); load(); } catch (x) { toast((x as Error).message, true); } };
  const del = async (c: C) => { if (!confirm(`Delete "${c.name}"? Articles in it will have no category.`)) return; try { await api(`/api/v1/admin/categories/${c.id}`, { method: "DELETE" }); toast("Deleted"); load(); } catch (x) { toast((x as Error).message, true); } };
  const siteName = sites.find((s) => s.id === site)?.name ?? "";
  return (<div className="page-center wide">
    <div className="head cc-head"><div><h1>Categories</h1><p>Group your blog articles. The colour is used for the category label on the website.</p></div>
      {sites.length > 1 && <label className="cc-site"><span>Website</span><select aria-label="Website" value={site} onChange={(e) => choose(e.target.value)}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}</div>

    <form className="card cc-add" onSubmit={add}>
      <div><b>Add a category</b><small>{siteName ? `For ${siteName}` : "Choose a website first"}</small></div>
      <div className="cc-add-row"><input type="text" aria-label="New category name" placeholder="e.g. AI Strategy" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn dark" disabled={!site}><Plus size={15} /> Add</button></div>
    </form>

    <div className="card cc-list">
      <div className="cc-list-h"><b>Your categories</b>{rows && <span className="cc-count">{rows.length}</span>}</div>
      {!site ? <p className="mut">Choose a website first.</p> : !rows ? <div className="skel"><div /><div /></div> : !rows.length
        ? <div className="empty-state"><div className="es-ic"><Tags size={28} /></div><h3>No categories yet</h3><p>Add your first one above.</p></div>
        : rows.map((c) => <div className="cc-row" key={c.id}>
          <span className={"cat-dot c-" + (c.color || "none")} aria-hidden />
          <input type="text" className="cc-name" aria-label={`Name of ${c.name}`} defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && patch(c, { name: e.target.value })} />
          <span className={"cc-pill c-" + (c.color || "none")}>{c.name}</span>
          <select aria-label={`Colour of ${c.name}`} value={c.color} onChange={(e) => patch(c, { color: e.target.value })}>{COLORS.map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>
          <button className="icon-btn" title="Delete category" aria-label={`Delete ${c.name}`} onClick={() => del(c)}><Trash2 size={14} /></button>
        </div>)}
      {rows && rows.length > 0 && <p className="cc-tip">Tip: click a name to rename it. Changes are saved when you click outside the box.</p>}
    </div>
    {el}</div>);
}
