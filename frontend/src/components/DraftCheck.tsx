"use client";
/* eslint-disable @next/next/no-img-element -- these are local browser screenshots returned as data URLs, not site images */
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, CircleX, MonitorSmartphone, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

type Check = { id: string; group: string; status: "ok" | "warn" | "fail"; label: string; detail: string };
type Shot = { page: string; width: number; bytes: number; file?: string; dataUrl?: string };
type RenderResponse = { available: boolean; checks: Check[]; screenshots: Shot[]; error?: string };
const ICON = { ok: <CircleCheck size={15} color="#16a34a" aria-label="Passed" />, warn: <CircleAlert size={15} color="#d97706" aria-label="Needs a look" />, fail: <CircleX size={15} color="#dc2626" aria-label="Needs fixing" /> };

/** The full check ("probe") of the whole draft: pages, links and pictures, phones, animation and leftovers, counted from its own files with no AI. Then one button
    fixes what can be fixed without rebuilding (texts against the brief, phone safety), and for AI-built sites another puts the complete polish prompt in the box. */
export function DraftCheck({ draftId, files, canRebuild, onApplied, onPolishPrompt }: { draftId: string; files: DFile[]; canRebuild: boolean; onApplied: (files: DFile[], textFields: DraftFields) => void; onPolishPrompt: () => void }) {
  const [checks, setChecks] = useState<Check[] | null>(null); const [hasBrief, setHasBrief] = useState(false); const [busy, setBusy] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [rendered, setRendered] = useState<Check[]>([]); const [shots, setShots] = useState<Shot[]>([]);
  const load = useCallback(async () => { try { const r = await api(`/api/v1/admin/drafts/${draftId}/polish`); setChecks(r.checks); setHasBrief(r.hasBrief); setRendered([]); setShots([]); } catch (e) { setErr((e as Error).message); } }, [draftId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load, files]);
  const fix = async () => {
    setErr(""); setMsg(""); setBusy("The AI is checking every text against your brief (up to 2 minutes)…");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/polish`, { method: "POST", body: {} }); onApplied(r.files, r.textFields); setChecks(r.checks); setMsg(`Checked ${r.texts} texts: ${r.changedTexts} corrected. The site is safe for phones. You can undo this in History.`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };
  const runRender = async () => {
    setErr(""); setMsg(""); setBusy("Opening the draft in a real browser at phone, tablet and desktop widths (up to a minute)…");
    try {
      const r = await api<RenderResponse>(`/api/v1/admin/drafts/${draftId}/render`, { method: "POST", body: {} });
      setRendered(r.checks); setShots(r.screenshots ?? []);
      setMsg(r.available ? "Opened in a browser. The Rendered checks and screenshots below show the draft as it is now." : "No Chrome or Edge is installed on this server, so screenshots are unavailable here.");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };
  const visible = [...(checks ?? []), ...rendered];
  const groups = [...new Set(visible.map((c) => c.group))]; const bad = visible.filter((c) => c.status !== "ok").length;
  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><ShieldCheck size={17} /> Full check</h2>
    {!checks ? <div className="skel" aria-busy="true"><div /><div /></div> : <>
      <p style={{ margin: "0 0 8px", fontSize: 13.5 }}>{bad ? <><b>{bad}</b> thing{bad === 1 ? "" : "s"} to look at.</> : <b>Everything passes.</b>} Counted from the files themselves, so it costs nothing.</p>
      {groups.map((g) => (<div key={g} style={{ margin: "10px 0" }}><b style={{ fontSize: 13 }}>{g}</b>
        <ul style={{ listStyle: "none", margin: "4px 0 0", padding: 0, display: "grid", gap: 4 }}>
          {visible.filter((c) => c.group === g).map((c) => (<li key={c.id} style={{ display: "grid", gridTemplateColumns: "18px 1fr", gap: 6, fontSize: 13 }}><span style={{ marginTop: 2 }}>{ICON[c.status]}</span><span><b style={{ fontWeight: 600 }}>{c.label}.</b> <span className="mut">{c.detail}</span></span></li>))}
        </ul></div>))}
    </>}
    <div role="status" aria-live="polite" style={{ minHeight: 18, fontSize: 12.5, margin: "8px 0" }}>{busy ? <span className="mut">{busy}</span> : msg ? <span style={{ color: "var(--ok, #16a34a)" }}>{msg}</span> : null}</div>
    {err && <p className="err-text" role="alert" style={{ margin: "0 0 8px" }}>{err}</p>}
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" className="btn dark sm" disabled={!!busy || !hasBrief} onClick={fix} title={hasBrief ? "Corrects wrong or invented texts and makes the site safe for phones" : "This draft has no saved brief"}><Wand2 size={13} /> Fix texts and phones with AI</button>
      {canRebuild && <button type="button" className="btn sm" disabled={!!busy} onClick={onPolishPrompt} title="Puts the complete polish instruction in the box below, for you to send"><Sparkles size={13} /> Full check and polish (everything)</button>}
      <button type="button" className="btn sm" disabled={!!busy} onClick={runRender} title="Opens the draft in Chrome or Edge at phone, tablet and desktop widths and measures what a file check cannot"><MonitorSmartphone size={13} /> Rendered check (phone, tablet, desktop)</button>
      <button type="button" className="btn sm" disabled={!!busy} onClick={load}>Check again</button>
    </div>
    {shots.some((s) => s.dataUrl) && <div style={{ marginTop: 10 }}>
      <b style={{ fontSize: 13 }}>Screenshots from the browser</b>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8, marginTop: 6 }}>
        {shots.filter((s) => !!s.dataUrl).map((s) => (<figure key={`${s.page}-${s.width}`} style={{ margin: 0 }}>
          <img src={s.dataUrl as string} alt={`${s.page} rendered at ${s.width} pixels`} style={{ width: "100%", border: "1px solid var(--line, #ddd)", borderRadius: 6, background: "#fff" }} />
          <figcaption className="mut" style={{ fontSize: 11, marginTop: 3 }}>{s.page} · {s.width}px</figcaption>
        </figure>))}
      </div>
    </div>}
    {!hasBrief && checks && <p className="mut" style={{ fontSize: 12.5, marginBottom: 0 }}>The AI fix needs the brief you filled in. Drafts made from “Use as Design Reference” keep it.</p>}
  </div>);
}

/** A notice above the editor when a copied website lost files (styles, scripts, fonts) and so looks broken, with one button that fetches them again from the reference's demo. */
export function RepairBanner({ draftId, files, isClone, onApplied }: { draftId: string; files: DFile[]; isClone: boolean; onApplied: (files: DFile[], textFields: DraftFields) => void }) {
  const [lost, setLost] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState("");
  useEffect(() => {
    if (!isClone) return; let live = true;
    api(`/api/v1/admin/drafts/${draftId}/polish`).then((r: { checks: Check[] }) => { if (live) setLost(r.checks.find((c) => c.id === "files" && c.status === "fail")?.detail ?? ""); }).catch(() => {});
    return () => { live = false; };
  }, [draftId, files, isClone]);
  const repair = async () => {
    setBusy(true); setErr("");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/repair`, { method: "POST", body: {} }); onApplied(r.files, r.textFields); setLost(""); setDone(r.added.length ? `Repaired: ${r.added.length} missing file(s) added. You can undo this in History.` : "Nothing could be fetched. The reference's demo may be offline."); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  // Missing files make the copy look broken, so the repair runs once by itself; the button stays for a second try.
  const tried = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (lost && !tried.current) { tried.current = true; void repair(); } }, [lost]);
  if (!isClone || (!lost && !done)) return null;
  return (<div className="card" role="status" style={{ marginBottom: 14, borderColor: lost ? "#d97706" : undefined }}>
    {lost ? <><b>This copy has files missing (styles, scripts or pictures).</b> <span className="mut">{lost}</span>
      <div style={{ marginTop: 8 }}><button type="button" className="btn dark sm" disabled={busy} onClick={repair}>{busy ? "Fetching the missing files…" : "Repair this copy"}</button></div></> : <span style={{ color: "var(--ok, #16a34a)" }}>{done}</span>}
    {err && <p className="err-text" role="alert" style={{ margin: "6px 0 0" }}>{err}</p>}
  </div>);
}

/** No blank picture places: when the draft has plain frames where photographs belong, they are filled with sample pictures (free online photos, or a drawn scene) by themselves. */
export function BlankPicturesBanner({ draftId, files, onApplied }: { draftId: string; files: DFile[]; onApplied: (files: DFile[], textFields: DraftFields) => void }) {
  const [blank, setBlank] = useState(0); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState("");
  useEffect(() => {
    let live = true;
    api(`/api/v1/admin/drafts/${draftId}/fill-images`).then((r: { blank: number }) => { if (live) setBlank(r.blank); }).catch(() => {});
    return () => { live = false; };
  }, [draftId, files]);
  const fill = async () => {
    setBusy(true); setErr("");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/fill-images`, { method: "POST", body: {} }); onApplied(r.files, r.textFields); setBlank(r.blank); setDone(`Filled ${r.online + r.drawn} picture place(s): ${r.online} online photo(s)${r.drawn ? `, ${r.drawn} drawn sample(s)` : ""}. Replace them with your own photos when you have them. You can undo this in History.`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const tried = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (blank > 0 && !tried.current) { tried.current = true; void fill(); } }, [blank]);
  if (!blank && !done) return null;
  return (<div className="card" role="status" style={{ marginBottom: 14, borderColor: blank ? "#d97706" : undefined }}>
    {blank ? <><b>{blank} picture place{blank === 1 ? " is" : "s are"} blank.</b> <span className="mut">{busy ? "Finding pictures for them…" : "They are filled with sample pictures by themselves."}</span>
      <div style={{ marginTop: 8 }}><button type="button" className="btn dark sm" disabled={busy} onClick={fill}>{busy ? "Filling…" : "Fill them with sample pictures"}</button></div></> : <span style={{ color: "var(--ok, #16a34a)" }}>{done}</span>}
    {err && <p className="err-text" role="alert" style={{ margin: "6px 0 0" }}>{err}</p>}
  </div>);
}
