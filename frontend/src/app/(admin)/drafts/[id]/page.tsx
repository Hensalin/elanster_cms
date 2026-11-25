"use client";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, Trash2 } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { Preview, type DFile, type EditMsg, type PreviewHandle, type Selection } from "@/components/DraftPreview";
import { DraftInspector } from "@/components/DraftInspector";
import { useSections } from "@/components/useSections";
import { DraftTextEditor, type DraftFields } from "@/components/DraftTextEditor";
import { AddSection } from "@/components/AddSection";
import { useClickEdit } from "@/components/DraftClickEdit";
import { DraftHistory } from "@/components/DraftHistory";
import { DraftImages } from "@/components/DraftImages";
import { DraftStyles } from "@/components/DraftStyles";
import { DraftBrandStyles } from "@/components/DraftBrandStyles";
import { DraftPages } from "@/components/DraftPages";
import { BlankPicturesBanner, DraftCheck, RepairBanner } from "@/components/DraftCheck";

/** One click: the AI audits the page against the anti-AI-look rules (labels over headings, icon-circle grids, stat strips, invented logos, filler words, brackets) and fixes them. */
const LESS_AI = "Review the whole website as a strict human editor and remove everything that makes it look or read as AI-made: labels or pills above headings, identical icon-in-circle feature grids, strips of big numbers or words over small labels, invented logos, emoji or typed glyphs used as icons, gradient text, nested cards, fade-in on every section, filler words (welcome to, journey, elevate, seamless, vibrant, passionate), invented facts, quotes or statistics, square brackets or placeholder text, and links to #. Keep the real content and the layout; vary the rhythm between sections; make every heading name a real thing and every button a verb plus what the visitor gets.";


/** The complete polish, in the order a careful editor would do it: every skill area, the latest rules, phones, animation, and last of all a strict check that the content is really this client's. */
const FULL_POLISH = "Run a full check and polish of the whole website, in this order, fixing everything you find while keeping the real content and the layout. (1) Apply every design skill in your instructions: typography, colour, layout and spacing, page sections, imagery and icons, accessibility, SEO and sharing details, forms and edge cases, and the anti-AI-slop and copy rules. (2) Apply the latest rules and remove anything that still looks like a template or like AI output. (3) Make it fully responsive: check 360, 390, 768, 1024 and 1440 pixels, no sideways scroll, 44px tap targets, readable type, a working mobile menu. (4) Make it ALIVE with the complete motion system: a hero load sequence, varied staggered scroll reveals (visible without JavaScript), ambient hero motion, parallax on the hero picture, counters for supplied numbers, a header that reacts to scrolling, hover and press feedback on every button and card, a sliding mobile menu, all at 60fps and with reduced motion respected; if a reference animation exists, match its kinds, timings and easing. (5) LAST, re-read the client brief and make the website really theirs: every name, place, time, number, address and claim must come from the brief (replace or remove anything invented or left over from a reference), every heading names a real thing, every button says what the visitor gets, and the pages and menu match the pages the client asked for. Do not add pictures or words that are not from the brief.";
type Q = { key: string; label: string; type: "text" | "textarea" | "color" | "list"; default: string; required: boolean; help: string };
type Draft = { id: string; name: string; kind: "template" | "ai"; source: { template?: string; answers?: Record<string, string>; brief?: Record<string, unknown>; clone?: { url?: string; pages?: number; assets?: number; at?: string } }; files: DFile[]; websiteId: string | null; textFields?: DraftFields };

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
  const [sel, setSel] = useState<Selection | null>(null);
  const [tab, setTab] = useState<"edit" | "pages" | "page" | "history">("edit");
  const [stylesRun, setStylesRun] = useState<{ index: number; nonce: number } | null>(null);
  const prev = useRef<PreviewHandle>(null);
  // What the preview reports: a click selects (the right-hand panel then shows only what fits it), a double-click edit saves text, the + bar opens the add picker.
  const onPreviewEdit = useCallback((m: EditMsg) => {
    if (m.type === "addAfter") setAddAfter(m.index);
    else if (m.type === "select") { setSel(m); setTab("edit"); }
    else if (m.type === "deselect") setSel(null);
    else clickEdit(m);
  }, [clickEdit]);
  const clearSel = useCallback(() => { setSel(null); prev.current?.post({ elClear: true }); }, []);
  const goPage = (p: string) => { setSel(null); setPage(p); };
  // A page that no longer exists (deleted, renamed, or removed by Undo) must not stay open in the preview.
  const missing = !!d && !d.files.some((f) => f.path === page);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (missing && d) { const next = d.files.find((f) => f.path === "index.html") ?? d.files.find((f) => /\.html?$/i.test(f.path)); if (next) { setSel(null); setPage(next.path); } } }, [missing, d]);
  // A change that moves or removes parts of the page makes the old selection point at the wrong thing, so the panel lets go of it.
  const onApplied = useCallback((files: DFile[], textFields: DraftFields) => onClickSaved(files, textFields), [onClickSaved]);

  const reload = async () => { const x: Draft = await api(`/api/v1/admin/drafts/${id}`); setD(x); return x; };
  useEffect(() => { (async () => { try {
    const x = await reload(); setName(x.name); setAns(x.source.answers ?? {});
    if (x.kind === "template") { const all = await api("/api/v1/admin/templates"); setQs(all.find((t: { slug?: string; questions?: Q[] }) => t.slug === x.source.template)?.questions ?? []); }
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
    <div className="head"><div><h1>{d.name}</h1><p>{d.source.clone ? "Cloned from reference" : d.kind === "ai" ? "Made with AI" : "From a template"} · change anything, nothing is published until the last step.</p></div><Link className="btn" href="/drafts"><ArrowLeft size={15} /> All drafts</Link></div>
    {d.kind === "ai" && <BlankPicturesBanner draftId={id} files={d.files} onApplied={(f, t) => { onApplied(f, t); clearSel(); }} />}
    <RepairBanner draftId={id} files={d.files} isClone={!!d.source.clone} onApplied={(f, t) => { onApplied(f, t); clearSel(); }} />
    {busy && <div className="card" role="status" style={{ marginBottom: 14 }}><b>{busy}</b><div className="skel" aria-busy="true" style={{ marginTop: 10 }}><div /></div></div>}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 350px", gap: 18, alignItems: "start" }}>
      <div>
        {d.kind === "ai" && <p className="mut" style={{ margin: "0 0 8px", fontSize: 13 }}><b>Click anything</b> on the page to change it in the panel on the right. Double-click text to type in the page. Hover the line between two sections to add one. Changes are instant and free; the AI is used only when you press an AI button.</p>}
        <Preview ref={prev} files={d.files} page={page} setPage={goPage} editable={d.kind === "ai"} onEdit={onPreviewEdit} sections={secs} highlight={sel ? { path: sel.path, tags: sel.tags } : null} />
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
        : <>
          {stylesRun && <DraftStyles key={stylesRun.nonce} draftId={id} files={d.files} page={page} secs={secs} onApplied={(f, t) => { onApplied(f, t); clearSel(); }} autoRun={stylesRun.index} />}
          <div role="tablist" aria-label="Editor panel" style={{ display: "flex", gap: 6 }}>
            {([["edit", "Edit"], ["pages", "Pages"], ["page", "Page"], ["history", "History"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={"btn sm" + (tab === k ? " dark" : "")} onClick={() => setTab(k)}>{l}{k === "edit" && sel ? " •" : ""}</button>)}
          </div>
          {tab === "edit" && <DraftInspector key={sel ? `${page}:${sel.kind}:${sel.path.join(".")}` : "none"} draftId={id} files={d.files} page={page} pages={d.files.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.path)} sel={sel} secs={secs}
            reference={(d.source as { reference?: { name: string; creator?: string | null; url: string } }).reference ?? null} onApplied={(f, t) => { onApplied(f, t); }}
            onNear={(mode) => prev.current?.post({ elSelect: mode })} actions={{ saveText: click.saveText, chooseImage: click.chooseImage, editVector: click.editVector }}
            onStyles={(index) => setStylesRun({ index, nonce: Date.now() })} onAdd={(index) => setAddAfter(index)} onClear={clearSel} />}
          {tab === "pages" && <DraftPages draftId={id} page={page} files={d.files} published={!!d.websiteId} onApplied={(f, t) => { onApplied(f, t); clearSel(); }} onOpen={(p) => { goPage(p); }} onRenamed={(from, to) => { if (page === from) goPage(to); }} />}
          {tab === "page" && <>
            <DraftCheck draftId={id} files={d.files} canRebuild={!d.source.clone} onApplied={(f, t) => { onApplied(f, t); clearSel(); }} onPolishPrompt={() => setFeedback(FULL_POLISH)} />
            <div className="card"><h2 style={{ marginTop: 0 }}>Ask the AI to change the whole page</h2>
              <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>For a change to one part, click that part instead: it is quicker and uses fewer AI credits.</p>
              <div className="field"><textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Make the hero bigger, use a darker blue, add a pricing section…" aria-label="What should change?" /></div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" disabled={!!busy || feedback.trim().length < 3} onClick={applyChange}><RefreshCw size={14} /> Apply change</button>
                <button className="btn" disabled={!!busy} title="Checks the whole website against the anti-AI-look rules and fixes what it finds" onClick={() => setFeedback(LESS_AI)}>Make it look less AI-made</button></div></div>
            <DraftStyles draftId={id} files={d.files} page={page} secs={secs} onApplied={onClickSaved} />
            <DraftBrandStyles draftId={id} files={d.files} onApplied={onClickSaved} />
            <AddSection draftId={id} activePath={page} files={d.files} sections={secs} onAdded={onClickSaved} />
            <DraftImages draftId={id} files={d.files} onDone={onClickSaved} />
            {d.textFields && <DraftTextEditor draftId={id} textFields={d.textFields} activePath={page} onSaved={(files, textFields) => setD((x) => (x ? { ...x, files, textFields } : x))} />}</>}
          {tab === "history" && <DraftHistory draftId={id} files={d.files} onMoved={(f, t) => { onClickSaved(f, t); clearSel(); }} />}</>}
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
    {addAfter !== null && <AddSection draftId={id} activePath={page} files={d.files} sections={secs} presetAfter={addAfter < 0 ? null : addAfter} onAdded={onClickSaved} onClose={() => setAddAfter(null)} />}{el}</>);
}
