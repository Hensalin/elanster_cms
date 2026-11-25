"use client";
import { useCallback, useRef, useState } from "react";
import { api } from "@/components/ui";
import { assetPathFor, type DFile, type EditMsg } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

/* Click-to-edit for an AI draft: receives clicks from the preview (DraftPreview EDITOR_JS) and saves them straight into
   the draft. Text uses the existing text-field engine (PUT drafts/[id]/edit); pictures and vectors use PUT drafts/[id]/asset.
   No AI is called, so every change is instant and free. */

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];
const readB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => bad(new Error("Could not read that file")); r.readAsDataURL(f); });

export function useClickEdit({ draftId, files, textFields, page, onSaved, toast }: {
  draftId: string; files: DFile[]; textFields?: DraftFields; page: string;
  onSaved: (files: DFile[], textFields: DraftFields) => void; toast: (m: string, err?: boolean) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingFrom = useRef<string | null>(null);
  const [svgIdx, setSvgIdx] = useState<number | null>(null);
  const [svgCode, setSvgCode] = useState("");
  const [busy, setBusy] = useState("");

  const saveText = useCallback(async (before: string, after: string) => {
    const pageFields = textFields?.files.find((p) => p.path === page)?.fields ?? [];
    const all = [...pageFields, ...(textFields?.global ?? [])];
    const hit = all.find((f) => norm(f.text) === before) ?? all.find((f) => norm(f.text).toLowerCase() === before.toLowerCase());
    if (!hit) { toast("This text can't be changed by clicking. Use the Edit text panel instead.", true); onSaved([...files], textFields!); return; }
    setBusy("Saving text…");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/edit`, { method: "PUT", body: { values: { [hit.key]: after } } }); onSaved(r.files, r.textFields); toast("Text saved"); }
    catch (e) { toast((e as Error).message, true); onSaved([...files], textFields!); }
    finally { setBusy(""); }
  }, [draftId, files, page, textFields, onSaved, toast]);

  const sendAsset = useCallback(async (body: object, done: string) => {
    setBusy("Saving…");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/asset`, { method: "PUT", body }); onSaved(r.files, r.textFields); toast(done); return true; }
    catch (e) { toast((e as Error).message, true); return false; }
    finally { setBusy(""); }
  }, [draftId, onSaved, toast]);

  const onEdit = useCallback((m: EditMsg) => {
    if (m.type === "text") { saveText(norm(m.before), norm(m.after)); return; }
    if (m.type === "image") {
      const from = assetPathFor(files, m.src);
      if (!from) { toast("This picture is drawn by the page's code and can't be replaced by clicking.", true); return; }
      pendingFrom.current = from; fileInput.current?.click(); return;
    }
    if (m.type === "svg") { setSvgCode(""); setSvgIdx(m.index); }
  }, [files, saveText, toast]);

  const onPickImage = async (list: FileList | null) => {
    const f = list?.[0]; const from = pendingFrom.current; pendingFrom.current = null;
    if (fileInput.current) fileInput.current.value = "";
    if (!f || !from) return;
    if (!TYPES.includes(f.type)) { toast("Use a PNG, JPG, WebP, GIF or SVG picture.", true); return; }
    if (f.size > 2_500_000) { toast("That picture is larger than 2.5 MB. Use a smaller one.", true); return; }
    await sendAsset({ kind: "image", from, file: { name: f.name, type: f.type, b64: await readB64(f) } }, "Picture replaced everywhere it was used");
  };

  const saveSvg = async (code: string) => {
    if (svgIdx === null) return;
    if (await sendAsset({ kind: "svg", page, index: svgIdx, svg: code }, "Vector replaced")) setSvgIdx(null);
  };

  const ui = (<>
    <input ref={fileInput} type="file" accept={TYPES.join(",")} hidden onChange={(e) => onPickImage(e.target.files)} aria-hidden="true" tabIndex={-1} />
    {busy && <div role="status" style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", background: "var(--ink)", color: "var(--bg, #fff)", padding: "8px 16px", borderRadius: 10, fontSize: 13, zIndex: 60 }}>{busy}</div>}
    {svgIdx !== null && <div role="dialog" aria-modal="true" aria-labelledby="svg-h" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 50, padding: 16 }}
      onClick={(e) => { if (e.target === e.currentTarget) setSvgIdx(null); }} onKeyDown={(e) => { if (e.key === "Escape") setSvgIdx(null); }}>
      <div className="card" style={{ width: "min(560px, 100%)" }}>
        <h2 id="svg-h" style={{ marginTop: 0 }}>Replace this vector</h2>
        <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>Upload an .svg file or paste SVG code. Its size and styling on the page stay the same. Scripts and outside links are removed for safety.</p>
        <div className="field"><label htmlFor="svg-file">SVG file</label>
          <input id="svg-file" type="file" accept=".svg,image/svg+xml" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSvgCode(await f.text()); }} /></div>
        <div className="field"><label htmlFor="svg-code">Or paste SVG code</label>
          <textarea id="svg-code" rows={6} value={svgCode} onChange={(e) => setSvgCode(e.target.value)} placeholder="<svg viewBox=&quot;0 0 24 24&quot;>…</svg>" spellCheck={false} style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }} /></div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button className="btn" type="button" onClick={() => setSvgIdx(null)}>Cancel</button>
          <button className="btn dark" type="button" disabled={!svgCode.trim() || !!busy} onClick={() => saveSvg(svgCode)}>Replace vector</button>
        </div>
      </div>
    </div>}
  </>);

  return { onEdit, ui };
}
