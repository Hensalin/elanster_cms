"use client";
import { useCallback, useRef, useState } from "react";
import { api } from "@/components/ui";
import { assetPathFor, type DFile, type EditMsg } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

/* Click-to-edit for an AI draft: receives clicks from the preview (DraftPreview EDITOR_JS) and saves them straight into
   the draft. Text uses the existing text-field engine (PUT drafts/[id]/edit); pictures and vectors use PUT drafts/[id]/asset;
   "make with AI" uses POST drafts/[id]/image-ai. Uploads and text edits call no AI, so they are instant and free. */

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];
const readB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => bad(new Error("Could not read that file")); r.readAsDataURL(f); });
type AiInfo = { available: boolean; provider: string | null };

export function useClickEdit({ draftId, files, textFields, page, onSaved, toast }: {
  draftId: string; files: DFile[]; textFields?: DraftFields; page: string;
  onSaved: (files: DFile[], textFields: DraftFields) => void; toast: (m: string, err?: boolean) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [imgFrom, setImgFrom] = useState<string | null>(null);
  const [aiInfo, setAiInfo] = useState<AiInfo | null>(null);
  const [aiPrompt, setAiPrompt] = useState("");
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

  const send = useCallback(async (url: string, method: string, body: object, message: string, done: string) => {
    setBusy(message);
    try { const r = await api(url, { method, body }); onSaved(r.files, r.textFields); toast(done); return true; }
    catch (e) { toast((e as Error).message, true); return false; }
    finally { setBusy(""); }
  }, [onSaved, toast]);

  /** A text edited in place in the preview (double-click) is saved here; clicks only select, and the right-hand panel opens the dialogs below. */
  const onEdit = useCallback((m: EditMsg) => { if (m.type === "text") saveText(norm(m.before), norm(m.after)); }, [saveText]);

  /** Opens the upload / make-with-AI dialog for the picture a clicked <img> or background shows. */
  const chooseImage = useCallback((src: string) => {
    const from = assetPathFor(files, src);
    if (!from) { toast("This picture is drawn by the page's code and can't be replaced from here.", true); return; }
    setAiPrompt(""); setImgFrom(from);
    if (!aiInfo) api(`/api/v1/admin/drafts/${draftId}/image-ai`).then((r) => setAiInfo({ available: !!r.available, provider: r.provider ?? null })).catch(() => setAiInfo({ available: false, provider: null }));
  }, [files, toast, aiInfo, draftId]);
  const editVector = useCallback((index: number) => { setSvgCode(""); setSvgIdx(index); }, []);

  const onPickImage = async (list: FileList | null) => {
    const f = list?.[0]; const from = imgFrom;
    if (fileInput.current) fileInput.current.value = "";
    if (!f || !from) return;
    if (!TYPES.includes(f.type)) { toast("Use a PNG, JPG, WebP, GIF or SVG picture.", true); return; }
    if (f.size > 2_500_000) { toast("That picture is larger than 2.5 MB. Use a smaller one.", true); return; }
    setImgFrom(null);
    await send(`/api/v1/admin/drafts/${draftId}/asset`, "PUT", { kind: "image", from, file: { name: f.name, type: f.type, b64: await readB64(f) } }, "Saving…", "Picture replaced everywhere it was used");
  };

  const makeAi = async () => {
    const from = imgFrom; if (!from) return; setImgFrom(null);
    await send(`/api/v1/admin/drafts/${draftId}/image-ai`, "POST", { from, prompt: aiPrompt.trim() || undefined }, "Making the picture with AI… this can take up to a minute", "New picture made and placed everywhere the old one was used");
  };

  const saveSvg = async (code: string) => {
    if (svgIdx === null) return;
    if (await send(`/api/v1/admin/drafts/${draftId}/asset`, "PUT", { kind: "svg", page, index: svgIdx, svg: code }, "Saving…", "Vector replaced")) setSvgIdx(null);
  };

  const overlay: React.CSSProperties = { position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 50, padding: 16 };
  const ui = (<>
    <input ref={fileInput} type="file" accept={TYPES.join(",")} hidden onChange={(e) => onPickImage(e.target.files)} aria-hidden="true" tabIndex={-1} />
    {busy && <div role="status" style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", background: "var(--ink)", color: "var(--bg, #fff)", padding: "8px 16px", borderRadius: 10, fontSize: 13, zIndex: 60 }}>{busy}</div>}
    {imgFrom !== null && <div role="dialog" aria-modal="true" aria-labelledby="img-h" style={overlay} onClick={(e) => { if (e.target === e.currentTarget) setImgFrom(null); }} onKeyDown={(e) => { if (e.key === "Escape") setImgFrom(null); }}>
      <div className="card" style={{ width: "min(520px, 100%)" }}>
        <h2 id="img-h" style={{ marginTop: 0 }}>Replace this picture</h2>
        <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>The new picture goes everywhere the old one was used on the site.</p>
        <button className="btn dark" type="button" onClick={() => fileInput.current?.click()} autoFocus>Upload a file</button>
        <small className="mut" style={{ marginLeft: 10 }}>PNG, JPG, WebP, GIF or SVG, up to 2.5 MB</small>
        <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "16px 0" }} />
        {aiInfo?.available ? <>
          <div className="field"><label htmlFor="img-ai">Or make one with AI</label>
            <textarea id="img-ai" rows={3} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} maxLength={400} placeholder="Describe the picture. Leave empty to use this picture's description." /></div>
          <button className="btn" type="button" disabled={!!busy} onClick={makeAi}>Make with AI</button>
          <small className="mut" style={{ display: "block", marginTop: 6 }}>It follows this site&rsquo;s style and colours. Each picture uses your {aiInfo.provider === "openai" ? "OpenAI" : "Gemini"} picture credit. You can undo it from History.</small>
        </> : <p className="mut" style={{ fontSize: 13, margin: 0 }}>{aiInfo ? "Picture AI is not connected. Add OPENAI_API_KEY or GEMINI_API_KEY to the backend settings to make pictures here." : "Checking picture AI…"}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}><button className="btn" type="button" onClick={() => setImgFrom(null)}>Cancel</button></div>
      </div>
    </div>}
    {svgIdx !== null && <div role="dialog" aria-modal="true" aria-labelledby="svg-h" style={overlay}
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

  return { onEdit, saveText, chooseImage, editVector, ui };
}
