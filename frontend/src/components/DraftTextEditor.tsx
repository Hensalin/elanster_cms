"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";

export type PageField = { key: string; label: string; group: string; tag: string; text: string };
export type DraftFields = { files: { path: string; slug: string; fields: PageField[] }[]; global: PageField[] };

/** A plain word for the kind of text, instead of the HTML tag name (mirrors the published-page editor's kindLabel). */
function kindLabel(tag: string) {
  const k: Record<string, string> = { a: "Link", button: "Button", li: "List item", label: "Label", blockquote: "Quote", q: "Quote", figcaption: "Caption", td: "Table cell", th: "Table heading" };
  return /^h[1-6]$/.test(tag) ? (tag === "h1" ? "Main heading" : "Heading") : k[tag] ?? "Text";
}

/** Click-editable text for an unpublished draft (Phase A of docs/ai-editor-roadmap.md): the same scan and the same
    splice engine the published-page editor uses, run straight against the draft's own files. There is no separate
    draft/published layer here — a saved change is the draft's new text, immediately. */
export function DraftTextEditor({ draftId, textFields, activePath, onSaved }: { draftId: string; textFields: DraftFields; activePath: string; onSaved: (files: DFile[], textFields: DraftFields) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(""); const [err, setErr] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const orig = useRef<Record<string, string>>({});

  useEffect(() => {
    const o: Record<string, string> = {}; for (const f of textFields.global) o[f.key] = f.text; for (const p of textFields.files) for (const f of p.fields) o[f.key] = f.text;
    orig.current = o; setVals((v) => ({ ...o, ...Object.fromEntries(Object.entries(v).filter(([k]) => k in o)) }));
  }, [textFields]);

  const save = async (pending: Record<string, string>) => {
    const changed = Object.fromEntries(Object.entries(pending).filter(([k, v]) => v !== orig.current[k]));
    if (!Object.keys(changed).length) return;
    setSaving(true); setErr("");
    try {
      const r = await api(`/api/v1/admin/drafts/${draftId}/edit`, { method: "PUT", body: { values: changed } });
      onSaved(r.files, r.textFields); setSaved("Saved"); setTimeout(() => setSaved(""), 2000);
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  };
  const onChange = (key: string, v: string) => {
    setVals((o) => { const next = { ...o, [key]: v }; if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => save(next), 900); return next; });
  };
  const flush = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } save(vals); };
  useEffect(() => () => { if (timer.current) save(vals); }, []); // eslint-disable-line

  const page = textFields.files.find((p) => p.path === activePath);
  const groups = new Map<string, PageField[]>();
  for (const f of page?.fields ?? []) { const g = groups.get(f.group) ?? []; g.push(f); groups.set(f.group, g); }
  if (textFields.global.length) groups.set("Header & footer (every page)", textFields.global);

  if (!page && !textFields.global.length) return null;
  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><Pencil size={16} /> Edit text <small className="mut" style={{ fontWeight: 400 }}>{saving ? "Saving…" : saved || (page ? page.path : "")}</small></h2>
    <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>Click any field and type. Changes save automatically and show in the preview above.</p>
    {![...groups.values()].flat().length && <p className="mut">No text was found on this page.</p>}
    {[...groups.entries()].map(([group, fields]) => (<div key={group} style={{ margin: "18px 0" }}>
      <b style={{ display: "block", fontSize: 13, color: "var(--muted)", marginBottom: 8 }}>{group}</b>
      {fields.map((f) => (<div className="field" key={f.key} style={{ marginBottom: 10 }}>
        <label htmlFor={"d-" + f.key}><small className="mut">{kindLabel(f.tag)}</small></label>
        {f.text.length > 70 || f.tag === "blockquote" || f.tag === "q"
          ? <textarea id={"d-" + f.key} rows={3} value={vals[f.key] ?? f.text} onChange={(e) => onChange(f.key, e.target.value)} onBlur={flush} />
          : <input id={"d-" + f.key} type="text" value={vals[f.key] ?? f.text} onChange={(e) => onChange(f.key, e.target.value)} onBlur={flush} />}
      </div>))}
    </div>))}
    {err && <p className="err-text" role="alert">{err}</p>}
    <button className="btn sm" type="button" onClick={flush} disabled={saving}><Check size={13} /> Save now</button>
  </div>);
}
