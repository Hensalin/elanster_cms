"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, FilePlus2, Home, ListPlus, ListX, Pencil, Search, Trash2, X } from "lucide-react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

export type PageRow = { path: string; slug: string; title: string; description: string; h1: string; home: boolean; status: "published" | "draft"; inNav: boolean; navLabel: string; noindex: boolean; sections: number; inLinks: number };
type Template = { key: string; label: string; hint: string };
type Data = { pages: PageRow[]; home: string; templates: Template[]; unused: string[]; publish: { skipped: string[]; brokenLinks: { page: string; to: string }[] }; editable: boolean };
type Changes = { added: string[]; changed: string[]; removed: string[]; skipped: string[]; conflicts: string[]; nothing?: boolean };
const slugFrom = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (<div className="modal" onClick={onClose}><div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, width: "100%", maxHeight: "88vh", overflow: "auto" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}><h2 style={{ margin: 0, flex: 1 }}>{title}</h2><button type="button" className="btn sm" onClick={onClose} aria-label="Close"><X size={14} /></button></div>{children}</div></div>);
}

/** The page manager: every page of the draft (read from its files), with add, rename, change address, search details, duplicate, hide, reorder, menu and delete, and
    publishing the changes to the live website. Every button calls the server and is saved in the draft's History. */
export function DraftPages({ draftId, page, files, published, onApplied, onOpen, onRenamed }: {
  draftId: string; page: string; files: DFile[]; published: boolean; onApplied: (files: DFile[], textFields: DraftFields) => void; onOpen: (path: string) => void; onRenamed: (from: string, to: string) => void;
}) {
  const [data, setData] = useState<Data | null>(null); const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [adding, setAdding] = useState(false); const [editing, setEditing] = useState<PageRow | null>(null); const [deleting, setDeleting] = useState<PageRow | null>(null);
  const [changes, setChanges] = useState<Changes | null>(null);
  const base = `/api/v1/admin/drafts/${draftId}`;

  const load = useCallback(async () => { try { setData(await api(`${base}/pages`)); } catch (e) { setErr((e as Error).message); } }, [base]);
  // Re-read the page list whenever the files change (also after Undo or Restore). The state is set after the request returns, not during the effect.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load, files]);

  /** One change. Updates the editor straight away from the server's answer. */
  const act = async (body: Record<string, unknown>, doing: string, done: string): Promise<{ ok: boolean; path?: string; notes?: string[] }> => {
    setErr(""); setMsg(""); setBusy(doing);
    try {
      const r = await api(`${base}/pages`, { method: "PUT", body });
      onApplied(r.files, r.textFields); setData((d) => (d ? { ...d, pages: r.pages, home: r.home, unused: r.unused, publish: r.publish } : d));
      setMsg([done, ...(r.notes ?? [])].join(" ")); return { ok: true, path: r.path, notes: r.notes };
    } catch (e) { setErr((e as Error).message); return { ok: false }; } finally { setBusy(""); }
  };
  const move = (p: PageRow, dir: -1 | 1) => {
    if (!data) return; const order = data.pages.filter((x) => !x.home).map((x) => x.path); const i = order.indexOf(p.path); const j = i + dir; if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]]; void act({ op: "reorder", order }, "Moving…", "Order saved.");
  };

  const checkLive = async (dry: boolean, force = false) => {
    setErr(""); setMsg(""); setBusy(dry ? "Checking what would change…" : "Publishing to the live website…");
    try {
      const r = await api(`${base}/republish`, { method: "POST", body: { dry, force } });
      setChanges(r); if (!dry) { setMsg(r.nothing ? "The live website already matches." : `Published: ${r.added.length} added, ${r.changed.length} changed, ${r.removed.length} removed.`); if (!r.nothing) setChanges(null); }
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(""); }
  };

  if (!data) return <div className="card">{err ? <p className="err-text" role="alert">{err}</p> : <div className="skel" aria-busy="true"><div /><div /></div>}</div>;
  const editable = data.editable;
  return (<div className="card">
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <h2 style={{ margin: 0, flex: 1 }}>Pages <small className="mut" style={{ fontWeight: 400 }}>{data.pages.length}</small></h2>
      <button type="button" className="btn dark sm" disabled={!editable || !!busy} onClick={() => setAdding(true)}><FilePlus2 size={14} /> Add new page</button>
    </div>
    {!editable && <p className="mut" style={{ fontSize: 13 }}>This design comes from a template, so its pages are fixed.</p>}
    <div role="status" aria-live="polite" style={{ minHeight: 18, fontSize: 12.5, margin: "6px 0" }}>{busy ? <span className="mut">{busy}</span> : msg ? <span style={{ color: "var(--ok, #16a34a)" }}>{msg}</span> : null}</div>
    {err && <p className="err-text" role="alert" style={{ margin: "0 0 6px" }}>{err}</p>}

    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
      {data.pages.map((p, i) => {
        const nonHome = data.pages.filter((x) => !x.home); const at = nonHome.findIndex((x) => x.path === p.path);
        return (<li key={p.path} style={{ border: "1px solid " + (p.path === page ? "#f26f2c" : "var(--line)"), borderRadius: 10, padding: 10, background: p.status === "draft" ? "var(--soft, #f8f8f8)" : undefined }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {p.home && <Home size={14} aria-label="Home page" />}
            <button type="button" onClick={() => onOpen(p.path)} style={{ all: "unset", cursor: "pointer", fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={`Open ${p.path} in the preview`}>{p.title}</button>
            {p.status === "draft" && <span className="badge IN_REVIEW">Hidden draft</span>}
            {p.inNav ? <span className="badge PUBLISHED">In menu</span> : <span className="badge DRAFT">Not in menu</span>}
            {p.noindex && <span className="badge DRAFT" title="Search engines are told to skip this page">No search</span>}
          </div>
          <small className="mut" style={{ display: "block", marginTop: 2 }}>/{p.home ? "" : p.slug} · {p.sections} section{p.sections === 1 ? "" : "s"}{p.inLinks ? ` · ${p.inLinks} link${p.inLinks === 1 ? "" : "s"} to it` : ""}</small>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={() => onOpen(p.path)}><Eye size={13} /> Open</button>
            <button type="button" className="btn sm" disabled={!editable || !!busy} onClick={() => setEditing(p)}><Pencil size={13} /> Details</button>
            <button type="button" className="btn sm" disabled={!editable || !!busy} onClick={() => void act({ op: "duplicate", path: p.path }, "Copying…", "Page copied as a hidden draft.").then((r) => { if (r.ok && r.path) onOpen(r.path); })}><Copy size={13} /> Duplicate</button>
            <button type="button" className="btn sm" disabled={!editable || !!busy} onClick={() => void act({ op: "menu", path: p.path, inMenu: !p.inNav }, "Saving…", p.inNav ? "Removed from the menu. The page is still there." : "Added to the menu.")}>{p.inNav ? <ListX size={13} /> : <ListPlus size={13} />}{p.inNav ? " Remove from menu" : " Add to menu"}</button>
            {!p.home && <button type="button" className="btn sm" disabled={!editable || !!busy} onClick={() => void act({ op: "status", path: p.path, status: p.status === "draft" ? "published" : "draft" }, "Saving…", p.status === "draft" ? "Page will be published." : "Page hidden. It stays here but is left off the website.")}>{p.status === "draft" ? <Eye size={13} /> : <EyeOff size={13} />}{p.status === "draft" ? " Publish" : " Hide"}</button>}
            {!p.home && <><button type="button" className="btn sm" aria-label={`Move ${p.title} up`} disabled={!editable || !!busy || at <= 0} onClick={() => move(p, -1)}><ArrowUp size={13} /></button>
              <button type="button" className="btn sm" aria-label={`Move ${p.title} down`} disabled={!editable || !!busy || at < 0 || at >= nonHome.length - 1} onClick={() => move(p, 1)}><ArrowDown size={13} /></button></>}
            {!p.home && <button type="button" className="btn danger sm" disabled={!editable || !!busy} onClick={() => setDeleting(p)}><Trash2 size={13} /> Delete</button>}
          </div>
          {i === 0 && <span hidden />}
        </li>);
      })}
    </ul>

    {data.unused.length > 0 && <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
      <b style={{ fontSize: 14 }}>Pictures no page uses ({data.unused.length})</b>
      <p className="mut" style={{ fontSize: 12.5, margin: "4px 0 8px" }}>They are kept until you clear them, because a page you add later may want them. {data.unused.slice(0, 4).join(", ")}{data.unused.length > 4 ? "…" : ""}</p>
      <button type="button" className="btn sm" disabled={!editable || !!busy} onClick={() => { if (confirm(`Remove ${data.unused.length} unused file(s) from this draft? You can bring them back from History.`)) void act({ op: "cleanup", paths: data.unused }, "Removing…", "Unused files removed."); }}><Trash2 size={13} /> Remove unused pictures</button>
    </div>}

    {published && <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
      <b style={{ fontSize: 14 }}>Live website</b>
      <p className="mut" style={{ fontSize: 12.5, margin: "4px 0 8px" }}>Changes here stay in this draft until you publish them. Hidden pages are left off.</p>
      <button type="button" className="btn dark sm" disabled={!!busy} onClick={() => checkLive(true)}>Review changes to publish</button>
      {changes && <div role="status" style={{ marginTop: 10, fontSize: 13 }}>
        {changes.nothing ? <p>The live website already matches this draft.</p> : <>
          <p style={{ margin: "0 0 4px" }}><b>{changes.added.length}</b> to add · <b>{changes.changed.length}</b> to change · <b>{changes.removed.length}</b> to remove{changes.skipped.length ? ` · ${changes.skipped.length} hidden page(s) left off` : ""}</p>
          {[...changes.added.map((x) => "+ " + x), ...changes.changed.map((x) => "~ " + x), ...changes.removed.map((x) => "− " + x)].slice(0, 10).map((x) => <div key={x} className="mut" style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }}>{x}</div>)}
          {changes.conflicts.length > 0 && <p className="err-text" role="alert">Someone changed these in the repository since the last publish: {changes.conflicts.join(", ")}. Publishing now would overwrite their version.</p>}
          {data.publish.brokenLinks.length > 0 && <p className="err-text">{data.publish.brokenLinks.length} link(s) point to hidden pages: {data.publish.brokenLinks.slice(0, 3).map((b) => `${b.page} → ${b.to}`).join(", ")}.</p>}
          <button type="button" className="btn dark sm" style={{ marginTop: 8 }} disabled={!!busy} onClick={() => { if (changes.conflicts.length && !confirm("Overwrite the repository's version of those files?")) return; void checkLive(false, changes.conflicts.length > 0); }}>{changes.conflicts.length ? "Overwrite and publish" : "Publish to the live website"}</button></>}
      </div>}
    </div>}

    {adding && <AddPageDialog data={data} base={base} onClose={() => setAdding(false)} onDone={(r) => { onApplied(r.files, r.textFields); setData((d) => (d ? { ...d, pages: r.pages, home: r.home, unused: r.unused, publish: r.publish } : d)); setAdding(false); setMsg(["Page created. It is open in the preview.", ...(r.notes ?? [])].join(" ")); if (r.path) onOpen(r.path); }} />}
    {editing && <DetailsDialog row={editing} base={base} onClose={() => setEditing(null)} act={act} onRenamed={onRenamed} />}
    {deleting && <DeleteDialog row={deleting} base={base} onClose={() => setDeleting(null)} onConfirm={async (relink) => { const r = await act({ op: "delete", path: deleting.path, relink }, "Deleting…", "Page deleted. Pictures were kept."); if (r.ok) { setDeleting(null); if (page === deleting.path) onOpen(data.home); } }} />}
  </div>);
}

function AddPageDialog({ data, base, onClose, onDone }: { data: Data; base: string; onClose: () => void; onDone: (r: { files: DFile[]; textFields: DraftFields; pages: PageRow[]; home: string; unused: string[]; publish: Data["publish"]; path?: string; notes?: string[] }) => void }) {
  const [title, setTitle] = useState(""); const [slug, setSlug] = useState(""); const [touched, setTouched] = useState(false); const [template, setTemplate] = useState("blank");
  const [copyFrom, setCopyFrom] = useState(data.home); const [description, setDescription] = useState(""); const [nav, setNav] = useState(true); const [status, setStatus] = useState<"draft" | "published">("draft");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const addr = touched ? slug : slugFrom(title);
  const taken = data.pages.some((p) => p.slug === addr && !p.home);
  const submit = async () => {
    setBusy(true); setErr("");
    try { onDone(await api(`${base}/pages`, { method: "PUT", body: { op: "add", title, slug: touched ? slug : undefined, template, copyFrom: template === "copy" ? copyFrom : undefined, description: description || undefined, nav, status } })); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (<Modal title="Add a new page" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2 && !taken) void submit(); }}>
      <div className="field"><label htmlFor="np-t">Page name</label><input id="np-t" type="text" autoFocus required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Plan your visit" /></div>
      <div className="field"><label htmlFor="np-s">Web address</label>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mut">/</span><input id="np-s" type="text" value={addr} maxLength={60} onChange={(e) => { setTouched(true); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")); }} aria-invalid={taken} style={{ flex: 1 }} /></div>
        <small className="mut">{taken ? "Another page already uses this address, so a number will be added." : "Made from the name. Letters, numbers and dashes."}</small></div>
      <fieldset style={{ border: 0, padding: 0, margin: "10px 0" }}><legend style={{ fontSize: 13, color: "var(--muted)", marginBottom: 6 }}>Start from</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
          {data.templates.map((t) => <label key={t.key} style={{ border: "1.5px solid " + (template === t.key ? "#f26f2c" : "var(--line)"), borderRadius: 10, padding: "8px 10px", cursor: "pointer", display: "block" }}>
            <input type="radio" name="tpl" checked={template === t.key} onChange={() => setTemplate(t.key)} style={{ marginRight: 6 }} /><b style={{ fontSize: 13.5 }}>{t.label}</b><small className="mut" style={{ display: "block", marginTop: 2 }}>{t.hint}</small></label>)}
        </div></fieldset>
      {template === "copy" && <div className="field"><label htmlFor="np-c">Page to copy</label><select id="np-c" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>{data.pages.map((p) => <option key={p.path} value={p.path}>{p.title}</option>)}</select></div>}
      <div className="field"><label htmlFor="np-d">Description for search results (optional)</label><textarea id="np-d" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One or two sentences about this page" /></div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "6px 0" }}><input type="checkbox" checked={nav} onChange={(e) => setNav(e.target.checked)} /> Add it to the navigation menu</label>
      <div role="radiogroup" aria-label="Page status" style={{ display: "flex", gap: 14, margin: "8px 0" }}>
        <label><input type="radio" name="st" checked={status === "draft"} onChange={() => setStatus("draft")} /> Save as a hidden draft</label>
        <label><input type="radio" name="st" checked={status === "published"} onChange={() => setStatus("published")} /> Publish with the website</label></div>
      <p className="mut" style={{ fontSize: 12.5 }}>You can preview the new page in the editor before anything goes live. Nothing is published until you press Publish.</p>
      {err && <p className="err-text" role="alert">{err}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn dark" disabled={busy || title.trim().length < 2}>{busy ? "Creating…" : "Create page"}</button></div>
    </form></Modal>);
}

function DetailsDialog({ row, base, onClose, act, onRenamed }: { row: PageRow; base: string; onClose: () => void; act: (b: Record<string, unknown>, doing: string, done: string) => Promise<{ ok: boolean; path?: string }>; onRenamed: (from: string, to: string) => void }) {
  const bare = row.title.replace(/\s*\|[^|]*$/, "");
  const [title, setTitle] = useState(bare); const [slug, setSlug] = useState(row.slug); const [desc, setDesc] = useState(row.description); const [label, setLabel] = useState(row.navLabel); const [noindex, setNoindex] = useState(row.noindex);
  const [ogTitle, setOgTitle] = useState(""); const [ogDesc, setOgDesc] = useState(""); const [ogImage, setOgImage] = useState(""); const [more, setMore] = useState(false); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { api(`${base}/pages`, { method: "POST", body: { path: row.path } }).then((r) => { setOgTitle(r.meta.ogTitle); setOgDesc(r.meta.ogDescription); setOgImage(r.meta.ogImage); }).catch(() => {}); }, [base, row.path]);
  const save = async () => {
    setBusy(true); setErr("");
    const body: Record<string, unknown> = { op: "update", path: row.path, title, description: desc, noindex, ogTitle, ogDescription: ogDesc, ogImage };
    if (!row.home && slug !== row.slug) body.slug = slug; if (row.inNav) body.navLabel = label;
    const r = await act(body, "Saving…", "Page details saved."); setBusy(false);
    if (r.ok) { if (r.path && r.path !== row.path) onRenamed(row.path, r.path); onClose(); }
    else setErr("Could not save. See the message in the panel.");
  };
  const len = desc.length;
  return (<Modal title={`Details: ${bare}`} onClose={onClose}>
    <div className="field"><label htmlFor="pd-t">Page title (shown in the browser tab and search results)</label><input id="pd-t" type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></div>
    <div className="field"><label htmlFor="pd-s">Web address</label>
      {row.home ? <p className="mut" style={{ margin: 0 }}>The home page always uses the main address.</p>
        : <><div style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mut">/</span><input id="pd-s" type="text" value={slug} maxLength={60} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} style={{ flex: 1 }} /></div>
          <small className="mut">Changing it updates every link and menu entry that points here.</small></>}</div>
    {row.inNav && <div className="field"><label htmlFor="pd-l">Name in the menu</label><input id="pd-l" type="text" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} /></div>}
    <div className="field"><label htmlFor="pd-d">Description for search results</label><textarea id="pd-d" rows={3} value={desc} maxLength={300} onChange={(e) => setDesc(e.target.value)} />
      <small className="mut" style={{ color: len > 0 && (len < 70 || len > 160) ? "#b45309" : undefined }}>{len} characters. About 120 to 155 works best.</small></div>
    <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "6px 0" }}><input type="checkbox" checked={noindex} onChange={(e) => setNoindex(e.target.checked)} /> Ask search engines not to list this page</label>
    <button type="button" className="btn sm" onClick={() => setMore(!more)}><Search size={13} /> {more ? "Hide" : "Show"} social sharing details</button>
    {more && <div style={{ marginTop: 8 }}>
      <div className="field"><label htmlFor="pd-ot">Title when shared</label><input id="pd-ot" type="text" value={ogTitle} maxLength={120} onChange={(e) => setOgTitle(e.target.value)} placeholder="Same as the page title" /></div>
      <div className="field"><label htmlFor="pd-od">Description when shared</label><textarea id="pd-od" rows={2} value={ogDesc} maxLength={300} onChange={(e) => setOgDesc(e.target.value)} /></div>
      <div className="field"><label htmlFor="pd-oi">Share picture (file on the site or a web address)</label><input id="pd-oi" type="text" value={ogImage} maxLength={300} onChange={(e) => setOgImage(e.target.value)} placeholder="images/hero.jpg" /></div></div>}
    {err && <p className="err-text" role="alert">{err}</p>}
    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn dark" disabled={busy || title.trim().length < 2} onClick={save}>{busy ? "Saving…" : "Save details"}</button></div>
  </Modal>);
}

function DeleteDialog({ row, base, onClose, onConfirm }: { row: PageRow; base: string; onClose: () => void; onConfirm: (relink: "home" | "leave") => Promise<void> }) {
  const [links, setLinks] = useState<{ page: string; count: number }[] | null>(null); const [relink, setRelink] = useState<"home" | "leave">("home"); const [busy, setBusy] = useState(false);
  useEffect(() => { api(`${base}/pages`, { method: "POST", body: { path: row.path } }).then((r) => setLinks(r.links)).catch(() => setLinks([])); }, [base, row.path]);
  const body = useMemo(() => (links ?? []).filter((l) => l.count > 0), [links]);
  return (<Modal title={`Delete “${row.title.replace(/\s*\|[^|]*$/, "")}”?`} onClose={onClose}>
    <p style={{ marginTop: 8 }}>This page, with its {row.sections} section{row.sections === 1 ? "" : "s"}, will be removed{row.inNav ? " and taken out of the menu" : ""}. <b>Pictures and files are not deleted</b>, because other pages may use them. You can bring the page back from History.</p>
    {links === null ? <p className="mut">Checking what links here…</p> : body.length > 0 && <fieldset style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10 }}>
      <legend style={{ fontSize: 13 }}>{body.reduce((n, l) => n + l.count, 0)} link(s) on {body.length} page(s) go here</legend>
      <label style={{ display: "block", margin: "4px 0" }}><input type="radio" name="rl" checked={relink === "home"} onChange={() => setRelink("home")} /> Send those links to the home page</label>
      <label style={{ display: "block", margin: "4px 0" }}><input type="radio" name="rl" checked={relink === "leave"} onChange={() => setRelink("leave")} /> Leave them (they will show an error page)</label></fieldset>}
    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}><button type="button" className="btn" onClick={onClose}>Keep the page</button>
      <button type="button" className="btn danger" disabled={busy || links === null} onClick={async () => { setBusy(true); await onConfirm(relink); setBusy(false); }}><Trash2 size={14} /> {busy ? "Deleting…" : "Delete page"}</button></div>
  </Modal>);
}
