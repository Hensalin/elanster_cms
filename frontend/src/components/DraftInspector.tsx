"use client";
/* The picture previews here are the draft's own files shown from data: addresses, which next/image cannot optimise, so plain <img> is right. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Link2, MousePointerClick, Palette, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { api } from "@/components/ui";
import { assetPathFor, dataUrl, type DFile, type Selection } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";
import type { PageSection } from "@/components/useSections";
import { parseHex } from "@/components/colour";

type Applied = (files: DFile[], textFields: DraftFields) => void;
export type InspectorActions = { saveText: (before: string, after: string) => void; chooseImage: (src: string) => void; editVector: (index: number) => void };
const IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
const SIZES = ["14px", "16px", "18px", "20px", "24px", "28px", "32px", "40px", "48px", "56px", "64px", "72px"];
const WEIGHTS: [string, string][] = [["400", "Regular"], ["500", "Medium"], ["600", "Semibold"], ["700", "Bold"], ["800", "Extra bold"]];
const RADII = ["0px", "8px", "16px", "24px", "999px"];
const KIND: Record<string, string> = { text: "Text", image: "Picture", svg: "Icon or drawing", video: "Video or player", block: "Block" };
const hex6 = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : /^#[0-9a-f]{3}$/i.test(c) ? "#" + c.slice(1).split("").map((x) => x + x).join("") : "#000000");

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (<div style={{ display: "grid", gridTemplateColumns: "88px minmax(0,1fr)", gap: 8, alignItems: "center", margin: "8px 0" }}>
    <span style={{ fontSize: 13, color: "var(--muted)" }}>{label}</span><div style={{ minWidth: 0 }}>{children}{hint && <small className="mut" style={{ display: "block", marginTop: 3 }}>{hint}</small>}</div></div>);
}
/** A colour: the swatch picker plus a box to type the hex code (#e8692a, e8692a or #e62). Typing applies on Enter or when you click away; the swatch applies after a short pause. */
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string, typed: boolean) => void }) {
  const [draft, setDraft] = useState<string | null>(null); const [bad, setBad] = useState(false);
  const shown = draft ?? hex6(value);
  const commit = () => {
    if (draft === null) return; const h = parseHex(draft);
    if (!h) { setBad(true); return; }
    setBad(false); setDraft(null); if (h !== hex6(value)) onChange(h, true);
  };
  return (<span style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <input type="color" aria-label={`${label}, colour picker`} value={hex6(value)} onChange={(e) => { setDraft(null); setBad(false); onChange(e.target.value, false); }} style={{ width: 44, height: 34, padding: 2, flex: "none" }} />
    <input type="text" aria-label={`${label}, hex code`} aria-invalid={bad} value={shown} onChange={(e) => { setDraft(e.target.value); setBad(false); }} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } else if (e.key === "Escape") { setDraft(null); setBad(false); } }}
      maxLength={7} spellCheck={false} autoComplete="off" placeholder="#e8692a" style={{ width: 92, fontFamily: "ui-monospace, Consolas, monospace", fontSize: 13, borderColor: bad ? "#c0392b" : undefined }} />
    {bad && <small role="alert" style={{ color: "#c0392b" }}>Use a hex code like #e8692a</small>}
  </span>);
}
const Head = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => <h3 style={{ margin: "16px 0 4px", fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}>{icon}{children}</h3>;

/** The right-hand "Edit" panel. Click anything in the preview and only the options that fit it appear here: text (edit it, change its link, colour, size, weight,
    alignment), a picture (replace it, pick any picture already on the site), an icon (replace, recolour), a video (change its address), a block or section (background,
    corners, ask the AI to change just this part, 4 styles, move, delete, add one after it). Every change is one step in History. Give this component a `key` that changes
    with the selection, so its fields start from what was clicked. */
export function DraftInspector({ draftId, files, page, pages, sel, secs, reference, onApplied, onNear, actions, onStyles, onAdd, onClear }: {
  draftId: string; files: DFile[]; page: string; pages: string[]; sel: Selection | null; secs: PageSection[] | null;
  reference?: { name: string; creator?: string | null; url: string } | null; onApplied: Applied; onNear: (mode: "parent" | "section") => void;
  actions: InspectorActions; onStyles: (index: number) => void; onAdd: (index: number) => void; onClear: () => void;
}) {
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const [text, setText] = useState(sel?.text ?? ""); const [href, setHref] = useState(sel?.link?.href ?? ""); const [video, setVideo] = useState("");
  const [ask, setAsk] = useState(""); const [st, setSt] = useState(sel?.style); const [icon, setIcon] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const call = async (body: Record<string, unknown>, doing = "Saving…", done = "Saved") => {
    setErr(""); setOk(""); setBusy(doing);
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/element`, { method: "PUT", body }); onApplied(r.files, r.textFields); setOk(done); setTimeout(() => setOk(""), 1800); return true; }
    catch (e) { setErr((e as Error).message); return false; } finally { setBusy(""); }
  };
  const style = (props: Record<string, string>, wait = 0) => {
    if (!sel) return; setSt((s) => (s ? { ...s, ...props } as typeof s : s));
    if (timer.current) clearTimeout(timer.current);
    const go = () => call({ op: "style", page, path: sel.path, tags: sel.tags, props });
    if (wait) timer.current = setTimeout(go, wait); else go();
  };

  const curPath = useMemo(() => (sel?.kind === "image" && sel.src ? assetPathFor(files, sel.src) : null), [files, sel]);
  const library = useMemo(() => files.filter((f) => IMG.test(f.path) && f.path !== curPath), [files, curPath]);
  const secInfo = sel?.sec ? secs?.find((s) => s.index === sel.sec!.index) : undefined;

  if (!sel) return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><MousePointerClick size={16} /> Edit</h2>
    <p style={{ margin: "0 0 10px" }}><b>Click anything on the page</b> to change it here.</p>
    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }} className="mut">
      <li>Text: edit it, change its link, colour or size</li><li>Picture: replace it or choose from your pictures</li><li>Video or icon: change its address or colour</li>
      <li>A section: ask the AI, try 4 styles, move it, delete it</li><li>Double-click text to type in the page itself</li></ul>
    <button type="button" className="btn sm" style={{ marginTop: 12 }} onClick={() => onAdd(-1)}><Plus size={13} /> Add something to the page</button>
    {reference && <p className="mut" style={{ fontSize: 12.5, margin: "14px 0 0" }}>Reference: <a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.name}</a>{reference.creator ? ` by ${reference.creator}` : ""}</p>}
  </div>);

  const showColor = sel.kind === "text" || sel.kind === "block";
  const sizes = st && !SIZES.includes(st.fontSize) && st.fontSize ? [...SIZES, st.fontSize].sort((a, b) => parseFloat(a) - parseFloat(b)) : SIZES;
  const isHeading = /^h[1-6]$/.test(sel.tag), isLinkish = sel.tag === "a" || sel.tag === "button" || !!sel.link;
  const label = sel.kind === "text" ? (isHeading ? "Heading" : isLinkish ? "Button or link" : "Text") : KIND[sel.kind];
  const nowrap = { whiteSpace: "nowrap" } as const;
  return (<div className="card">
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: "#f26f2c", flex: "none" }} />
      <h2 style={{ margin: 0, fontSize: 17 }}>{label}</h2><small className="mut">&lt;{sel.tag}&gt;</small>
      <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
        <button type="button" className="btn sm" onClick={() => onNear("parent")} title="Select the part that contains this">Select parent</button>
        <button type="button" className="btn sm" onClick={onClear} aria-label="Stop editing this">Done</button></span>
    </div>
    <div role="status" aria-live="polite" style={{ minHeight: 18, fontSize: 12.5, marginTop: 6 }}>{busy ? <span className="mut">{busy}</span> : ok ? <span style={{ color: "var(--ok, #16a34a)" }}>{ok}</span> : null}</div>
    {err && <p className="err-text" role="alert" style={{ margin: "4px 0" }}>{err}</p>}

    {sel.kind === "text" && <>
      <label htmlFor="in-text" style={{ fontSize: 13, color: "var(--muted)" }}>Words</label>
      <textarea id="in-text" rows={sel.text && sel.text.length > 80 ? 5 : 2} value={text} onChange={(e) => setText(e.target.value)} style={{ width: "100%", marginTop: 4 }}
        onBlur={() => { if (text.trim() && text.trim() !== (sel.text ?? "").trim()) actions.saveText(sel.text ?? "", text.trim()); }} />
      <small className="mut">Click outside the box to save. Or double-click the words in the page.</small>
    </>}

    {sel.link && <>
      <Head icon={<Link2 size={14} />}>Link</Head>
      <input type="text" list="in-pages" value={href} onChange={(e) => setHref(e.target.value)} placeholder="https://…  or  about.html  or  #contact" aria-label="Where this goes" autoComplete="off" spellCheck={false} style={{ width: "100%" }}
        onBlur={() => { if (href.trim() !== sel.link!.href) call({ op: "link", page, path: sel.link!.path, tags: sel.link!.tags, href: href.trim() }, "Saving link…", "Link changed"); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      <datalist id="in-pages">{pages.map((p) => <option key={p} value={p} />)}</datalist>
      <small className="mut">A page of this site, a web address, an email (mailto:) or a part of this page (#name).</small>
    </>}

    {sel.kind === "image" && <>
      {curPath && files.find((f) => f.path === curPath) && <img src={dataUrl(files.find((f) => f.path === curPath)!)} alt="" style={{ maxWidth: "100%", maxHeight: 130, borderRadius: 8, border: "1px solid var(--line)", display: "block", margin: "6px 0" }} />}
      <button type="button" className="btn dark sm" onClick={() => sel.src && actions.chooseImage(sel.src)}>Upload a new picture or make one with AI</button>
      {curPath && library.length > 0 && <>
        <p style={{ margin: "14px 0 6px", fontSize: 13, color: "var(--muted)" }}>Or use a picture already on this site ({library.length})</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(64px, 1fr))", gap: 8 }}>
          {library.map((f) => (<button key={f.path} type="button" disabled={!!busy} title={f.path} aria-label={`Use ${f.path}`} onClick={() => call({ op: "reuse", from: curPath, to: f.path }, "Changing picture…", "Picture changed")}
            style={{ padding: 0, border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden", background: "var(--soft, #f3f4f6)", cursor: "pointer", aspectRatio: "1" }}>
            <img src={dataUrl(f)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></button>))}
        </div></>}
      {!curPath && <p className="mut" style={{ fontSize: 12.5 }}>This picture is drawn by the page&apos;s code, so it can only be changed by asking the AI.</p>}
    </>}

    {sel.kind === "svg" && <>
      <button type="button" className="btn dark sm" onClick={() => sel.index !== undefined && actions.editVector(sel.index)}>Replace it with another drawing</button>
      <Row label="Colour" hint="Changes every colour inside this drawing."><ColorField label="Icon colour" value={icon ?? sel.iconColor ?? st?.color ?? ""} onChange={(color, typed) => {
        if (sel.index === undefined) return; setIcon(color); if (timer.current) clearTimeout(timer.current);
        const go = () => call({ op: "svgcolor", page, index: sel.index, color }, "Recolouring…", "Colour changed"); if (typed) go(); else timer.current = setTimeout(go, 500); }} /></Row>
    </>}

    {sel.kind === "video" && <>
      <input type="url" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="Paste a new YouTube, Vimeo, Spotify… address" aria-label="New video address" autoComplete="off" spellCheck={false} style={{ width: "100%" }} />
      <button type="button" className="btn dark sm" style={{ marginTop: 8 }} disabled={!video.trim() || !!busy} onClick={() => call({ op: "video", page, path: sel.path, tags: sel.tags, url: video.trim() }, "Changing video…", "Video changed")}>Change video</button>
    </>}

    {(showColor || sel.kind === "image") && <>
      <Head icon={<Palette size={14} />}>Look</Head>
      {showColor && <Row label="Colour"><ColorField label="Text colour" value={st?.color ?? ""} onChange={(c, typed) => style({ color: c }, typed ? 0 : 500)} /></Row>}
      {sel.kind === "block" && <Row label="Background"><span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <ColorField label="Background colour" value={st?.background ?? ""} onChange={(c, typed) => style({ background: c }, typed ? 0 : 500)} />
        <button type="button" className="btn sm" onClick={() => style({ background: "transparent" })}>None</button></span></Row>}
      {sel.kind === "text" && <>
        <Row label="Size"><select aria-label="Text size" value={st?.fontSize ?? ""} onChange={(e) => style({ fontSize: e.target.value })} style={{ width: "100%" }}>{sizes.map((s) => <option key={s} value={s}>{s}</option>)}</select></Row>
        <Row label="Weight"><select aria-label="Text weight" value={WEIGHTS.some(([v]) => v === st?.fontWeight) ? st?.fontWeight : ""} onChange={(e) => style({ fontWeight: e.target.value })} style={{ width: "100%" }}>{!WEIGHTS.some(([v]) => v === st?.fontWeight) && <option value="">{st?.fontWeight}</option>}{WEIGHTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Row>
        <Row label="Align"><span style={{ display: "flex", gap: 6 }} role="group" aria-label="Text alignment">{["left", "center", "right"].map((a) => <button key={a} type="button" className={"btn sm" + (st?.textAlign === a ? " dark" : "")} aria-pressed={st?.textAlign === a} onClick={() => style({ textAlign: a })} style={nowrap}>{a[0].toUpperCase() + a.slice(1)}</button>)}</span></Row></>}
      {(sel.kind === "block" || sel.kind === "image") && <Row label="Corners"><select aria-label="Corner roundness" value={RADII.includes(st?.borderRadius ?? "") ? st?.borderRadius : ""} onChange={(e) => style({ borderRadius: e.target.value })} style={{ width: "100%" }}>{!RADII.includes(st?.borderRadius ?? "") && <option value="">{st?.borderRadius || "0px"}</option>}{RADII.map((r) => <option key={r} value={r}>{r === "0px" ? "Square" : r === "999px" ? "Fully round" : r}</option>)}</select></Row>}
      <button type="button" className="btn sm" style={{ marginTop: 6 }} onClick={() => style({ color: "", background: "", fontSize: "", fontWeight: "", textAlign: "", borderRadius: "" })}>Reset how this looks</button>
    </>}

    {sel.sec && <>
      <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "18px 0 4px" }} />
      <Head icon={<Sparkles size={14} />}>This section{secInfo ? `: ${secInfo.label}` : ""}</Head>
      <button type="button" className="btn sm" onClick={() => onNear("section")} style={{ marginBottom: 8 }}>Select the whole section</button>
      <label htmlFor="in-ask" style={{ fontSize: 13, color: "var(--muted)", display: "block" }}>Ask the AI to change just this section</label>
      <textarea id="in-ask" rows={2} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Make the heading bigger, put the picture on the right…" maxLength={500} style={{ width: "100%", marginTop: 4 }} />
      <button type="button" className="btn dark sm" style={{ marginTop: 6 }} disabled={ask.trim().length < 3 || !!busy} onClick={async () => { if (await call({ op: "instruct", page, index: sel.sec!.index, instruction: ask.trim() }, "The AI is changing this section (up to a minute)…", "Section changed")) { setAsk(""); onClear(); } }}><Wand2 size={13} /> Change with AI</button>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" className="btn sm" onClick={() => onStyles(sel.sec!.index)}>Show 4 styles</button>
        <button type="button" className="btn sm" disabled={!!busy} onClick={async () => { if (await call({ op: "section", page, index: sel.sec!.index, action: "up" }, "Moving…", "Moved up")) onClear(); }}><ArrowUp size={13} /> Up</button>
        <button type="button" className="btn sm" disabled={!!busy} onClick={async () => { if (await call({ op: "section", page, index: sel.sec!.index, action: "down" }, "Moving…", "Moved down")) onClear(); }}><ArrowDown size={13} /> Down</button>
        <button type="button" className="btn sm" onClick={() => onAdd(sel.sec!.index)}><Plus size={13} /> Add after</button>
        <button type="button" className="btn danger sm" disabled={!!busy} onClick={async () => { if (!confirm("Delete this section from the page? You can bring it back from History.")) return; if (await call({ op: "section", page, index: sel.sec!.index, action: "delete" }, "Deleting…", "Section deleted")) onClear(); }}><Trash2 size={13} /> Delete</button>
      </div>
    </>}
  </div>);
}
