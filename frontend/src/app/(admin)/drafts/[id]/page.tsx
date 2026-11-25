"use client";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, Trash2 } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { Preview, type DFile, type EditMsg } from "@/components/DraftPreview";
import { useSections } from "@/components/useSections";
import { DraftTextEditor, type DraftFields } from "@/components/DraftTextEditor";
import { AddSection } from "@/components/AddSection";
import { useClickEdit } from "@/components/DraftClickEdit";
import { DraftHistory } from "@/components/DraftHistory";
import { DraftImages } from "@/components/DraftImages";
import { DraftStyles } from "@/components/DraftStyles";

type Q = { key: string; label: string; type: "text" | "textarea" | "color" | "list"; default: string; required: boolean; help: string };
type Draft = { id: string; name: string; kind: "template" | "ai"; source: { template?: string; answers?: Record<string, string>; brief?: any }; files: DFile[]; websiteId: string | null; textFields?: DraftFields };

/** The workspace for one draft: look at it, change it, and only at the end connect GitHub and publish. */
export default function DraftPage() {
  const { id } = useParams<{ id: string }>(); const router = useRouter(); const { toast, el } = useToast();
  const [d, setD] = useState<Draft | null>(null); const [qs, setQs] = useState<Q[]>([]); const [ans, setAns] = useState<Record<string, string>>({}); const [name, setName] = useState("");
  const [page, setPage] = useState("index.html"); const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [saved, setSaved] = useState("");
  const [feedback, setFeedback] = useState(""); const [repo, setRepo] = useState(""); const [branch, setBranch] = useState("main"); const [domain, setDomain] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onClickSaved = useCallback((files: DFile[], textFields: DraftFields) => setD((x) => (x ? { ...x, files, textFields: textFields ?? x.textFields } : x)), []);
  const click = useClickEdit({ draftId: id, files: d?.files ?? [], textFields: d?.textFields, page, onSaved: onClickSaved, toast });
  const secs = useSections(id, page, d?.files);
  const [addAfter, setAddAfter] = useState<number | null>(null);
  const clickEdit = click.onEdit;
  const onPreviewEdit = useCallback((m: EditMsg) => { if (m.type === "addAfter") setAddAfter(m.index); else clickEdit(m); }, [clickEdit]);

  const reload = async () => { const x: Draft = await api(`/api/v1/admin/drafts/${id}`); setD(x); return x; };
  useEffect(() => { (async () => { try {
    const x = await reload(); setName(x.name); setAns(x.source.answers ?? {});
    if (x.kind === "template") { const all = await api("/api/v1/admin/templates"); setQs(all.find((t: any) => t.slug === x.source.template)?.questions ?? []); }
  } catch (e) { setErr((e as Error).message); } })(); }, [id]); // eslint-disable-line

  /** A template draft is built again after every change, so the preview follows what the person types. */
  const change = (patch: { answers?: Record<string, string>; name?: string }) => {
    if (patch.answers) setAns(patch.answers); if (patch.name !== undefined) setName(patch.name);
    if (timer.current) clearTimeout(timer.current); setSaved("Saving…");
    timer.current = setTimeout(async () => { try { const r = await api(`/api/v1/admin/drafts/${id}`, { method: "PUT", body: { answers: patch.answers ?? ans, name: (patch.name ?? name).trim().length >= 2 ? (patch.name ?? name) : undefined } });
      setD((x) => (x ? { ...x, files: r.files ?? x.files, name: patch.name ?? x.name } : x)); setSaved("Saved"); setErr(""); } catch (e) { setSaved(""); setErr((e as Error).message); } }, 700);
  };
  const applyChange = async () => { if (!d) return; setErr(""); setBusy("The AI is changing your website. This takes 1 to 3 minutes…");
    try { const r = await api("/api/v1/admin/ai/generate", { method: "POST", body: { brief: d.source.brief, previous: { files: d.files.filter((f) => !f.b64), feedback } } });
      await api(`/api/v1/admin/drafts/${id}`, { method: "PUT", body: { files: r.files, label: `AI: ${feedback.trim().slice(0, 70)}` } }); await reload(); setFeedback(""); toast("Changed"); } catch (e) { setErr((e as Error).message); } finally { setBusy(""); } };
  const publish = async () => { setErr(""); setBusy("Publishing…");
    try { await api(`/api/v1/admin/drafts/${id}/publish`, { method: "POST", body: { gitRepo: repo, gitBranch: branch || "main", domain } }); toast(`${name} is now a website`); router.push("/websites"); } catch (e) { setErr((e as Error).message); setBusy(""); } };

  if (!d) return err ? <p className="err-text">{err}</p> : <div className="skel" aria-busy="true"><div /><div /><div /></div>;
  return (<>
    <div className="head"><div><h1>{d.name}</h1><p>{d.kind === "ai" ? "Made with AI" : "From a template"} · change anything, nothing is published until the last step.</p></div><Link className="btn" href="/drafts"><ArrowLeft size={15} /> All drafts</Link></div>
    {busy && <div className="card" role="status" style={{ marginBottom: 14 }}><b>{busy}</b><div className="skel" aria-busy="true" style={{ marginTop: 10 }}><div /></div></div>}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 350px", gap: 18, alignItems: "start" }}>
      <div>
        {d.kind === "ai" && <p className="mut" style={{ margin: "0 0 8px", fontSize: 13 }}><b>Click to edit:</b> click any text in the preview and type (Enter saves, Esc cancels). Click a picture or icon to replace it. No AI is used, so changes are instant.</p>}
        <Preview files={d.files} page={page} setPage={setPage} editable={d.kind === "ai"} onEdit={onPreviewEdit} sections={secs} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {d.kind === "template" ? <div className="card"><h2 style={{ marginTop: 0 }}>Customise <small className="mut" style={{ fontWeight: 400 }}>{saved}</small></h2>
          <div className="field"><label htmlFor="dn">Website name</label><input id="dn" type="text" value={name} onChange={(e) => change({ name: e.target.value })} /></div>
          {qs.map((q) => (<div className="field" key={q.key}><label htmlFor={"q-" + q.key}>{q.label}{q.required && " *"}</label>
            {q.type === "textarea" || q.type === "list" ? <textarea id={"q-" + q.key} rows={q.type === "list" ? 4 : 3} value={ans[q.key] ?? q.default} onChange={(e) => change({ answers: { ...ans, [q.key]: e.target.value } })} />
              : q.type === "color" ? <input id={"q-" + q.key} type="color" value={/^#[0-9a-f]{6}$/i.test(ans[q.key] ?? q.default) ? (ans[q.key] ?? q.default) : "#2563eb"} onChange={(e) => change({ answers: { ...ans, [q.key]: e.target.value } })} style={{ width: 70, height: 40, padding: 2 }} />
              : <input id={"q-" + q.key} type="text" value={ans[q.key] ?? q.default} onChange={(e) => change({ answers: { ...ans, [q.key]: e.target.value } })} />}
            {q.type === "list" && <small>One item per line.</small>}</div>))}
          {!qs.length && <p className="mut">This design has no questions. Change the text after publishing, in the page editor.</p>}</div>
        : <><DraftHistory draftId={id} files={d.files} onMoved={onClickSaved} />
          <DraftStyles draftId={id} files={d.files} page={page} secs={secs} onApplied={onClickSaved} />
          <div className="card"><h2 style={{ marginTop: 0 }}>Ask AI to change something bigger</h2>
          <div className="field"><textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Make the hero bigger, use a darker blue, add a pricing section…" aria-label="What should change?" /></div>
          <button className="btn" disabled={!!busy || feedback.trim().length < 3} onClick={applyChange}><RefreshCw size={14} /> Apply change</button></div>
          <DraftImages draftId={id} files={d.files} onDone={onClickSaved} />
          {d.textFields && <DraftTextEditor draftId={id} textFields={d.textFields} activePath={page} onSaved={(files, textFields) => setD((x) => (x ? { ...x, files, textFields } : x))} />}
          <AddSection draftId={id} activePath={page} files={d.files} sections={secs} onAdded={onClickSaved} /></>}
        {d.websiteId ? <div className="card"><h2 style={{ marginTop: 0 }}>Published</h2><p className="mut">This draft is already a website.</p><Link className="btn dark" href="/websites">Open Websites</Link></div>
        : <form className="card" onSubmit={(e) => { e.preventDefault(); publish(); }}><h2 style={{ marginTop: 0 }}>Last step: publish</h2>
          <p className="mut" style={{ marginTop: -4 }}>Connect an empty GitHub repository. The files are saved there and the website joins your CMS.</p>
          <div className="field"><label htmlFor="p-r">GitHub repository (new, empty)</label><input id="p-r" type="text" required value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="Hensalin/my-website" autoComplete="off" spellCheck={false} /></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 8 }}><div className="field"><label htmlFor="p-b">Branch</label><input id="p-b" type="text" value={branch} onChange={(e) => setBranch(e.target.value)} /></div>
            <div className="field"><label htmlFor="p-d">Live address</label><input id="p-d" type="text" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="optional" /></div></div>
          <button className="btn dark" disabled={!!busy}>Connect GitHub and publish</button></form>}
        {err && <p className="err-text" role="alert">{err}</p>}
        <button className="btn danger" onClick={async () => { if (!confirm(`Delete the draft “${d.name}”?`)) return; try { await api(`/api/v1/admin/drafts/${id}`, { method: "DELETE" }); router.push("/drafts"); } catch (e) { setErr((e as Error).message); } }}><Trash2 size={14} /> Delete draft</button>
      </div></div>{click.ui}
    {addAfter !== null && <AddSection draftId={id} activePath={page} files={d.files} sections={secs} presetAfter={addAfter} onAdded={onClickSaved} onClose={() => setAddAfter(null)} />}{el}</>);
}
