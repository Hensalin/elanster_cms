"use client";
import { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";

type Info = { available: boolean; provider: string | null; max: number; slots: { path: string; alt: string }[] };

/** "Make all pictures": replaces every photo in the draft (up to 6, never the logo) with a new AI picture that follows the
    site's style and shows what the picture's own description says. One undo in History puts the old pictures back. */
export function DraftImages({ draftId, files, onDone }: { draftId: string; files: DFile[]; onDone: (files: DFile[], textFields: DraftFields) => void }) {
  const [info, setInfo] = useState<Info | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { api(`/api/v1/admin/drafts/${draftId}/image-ai`).then(setInfo).catch(() => setInfo(null)); }, [draftId, files]);
  if (!info) return null;
  const n = Math.min(info.slots.length, info.max);
  const run = async () => {
    if (!confirm(`Make ${n} new picture${n === 1 ? "" : "s"} with AI? Each one uses your ${info.provider === "openai" ? "OpenAI" : "Gemini"} picture credit, and it can take a few minutes. You can undo it from History.`)) return;
    setBusy(true); setErr(""); setMsg("");
    try { const r = await api(`/api/v1/admin/drafts/${draftId}/image-ai`, { method: "POST", body: { all: true } }); onDone(r.files, r.textFields);
      setMsg(`${r.done.length} picture${r.done.length === 1 ? "" : "s"} made.${r.failed.length ? ` ${r.failed.length} failed: ${r.failed[0].error}` : ""}`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><ImagePlus size={16} /> Pictures</h2>
    {!info.available ? <p className="mut" style={{ margin: 0, fontSize: 13 }}>Picture AI is not connected. Add <code>OPENAI_API_KEY</code> or <code>GEMINI_API_KEY</code> to the backend settings to make pictures. You can still click any picture in the preview to upload your own.</p>
      : !info.slots.length ? <p className="mut" style={{ margin: 0, fontSize: 13 }}>This site has no photos to replace. Its artwork is drawn as vectors; click a vector in the preview to replace it.</p>
      : <><p className="mut" style={{ marginTop: -4, fontSize: 13 }}>{info.slots.length} picture{info.slots.length === 1 ? "" : "s"} on this site. AI can make new ones in the site&rsquo;s style, matching each picture&rsquo;s description{info.slots.length > info.max ? ` (the first ${info.max})` : ""}.</p>
        <button type="button" className="btn" disabled={busy} onClick={run}>{busy ? "Making pictures…" : `Make ${n} picture${n === 1 ? "" : "s"} with AI`}</button></>}
    {msg && <p role="status" style={{ marginBottom: 0, fontSize: 13 }}>{msg}</p>}
    {err && <p className="err-text" role="alert" style={{ marginBottom: 0 }}>{err}</p>}
  </div>);
}
