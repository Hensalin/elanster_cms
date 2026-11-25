"use client";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "@/components/ui";

export type Q = { key: string; label: string; type: "text" | "textarea" | "color" | "list"; default: string; required: boolean; help: string };
export type TD = { slug: string; name: string; description: string; questions: Q[] };

export function Wizard({ t, onBack, onDone }: { t: TD; onBack: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState("");
  const [ans, setAns] = useState<Record<string, string>>(() => Object.fromEntries(t.questions.map((q) => [q.key, q.default])));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setAns((a) => ({ ...a, [k]: v }));
  return (<>
    <div className="head"><div><h1>{t.name}</h1><p>{t.description}</p></div><button className="btn" onClick={onBack}><ArrowLeft size={15} /> All templates</button></div>
    <form className="card" style={{ maxWidth: 720 }} onSubmit={async (e) => {
      e.preventDefault(); setErr(""); setBusy(true);
      try { const r = await api("/api/v1/admin/drafts", { method: "POST", body: { kind: "template", template: t.slug, name, answers: ans } }); onDone(r.id); }
      catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }}>
      <h2>1. Name your website</h2>
      <div className="field"><label htmlFor="wn">Website name</label><input id="wn" type="text" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Hope Fellowship" /><small>Nothing is published yet. You can change everything on the next screen.</small></div>
      {t.questions.length > 0 && <h2 style={{ marginTop: 22 }}>2. Tell us about it</h2>}
      {t.questions.map((q) => (<div className="field" key={q.key}><label htmlFor={"q-" + q.key}>{q.label}{q.required && " *"}</label>
        {q.type === "textarea" || q.type === "list" ? <textarea id={"q-" + q.key} rows={q.type === "list" ? 4 : 3} required={q.required} value={ans[q.key] ?? ""} onChange={(e) => set(q.key, e.target.value)} />
          : q.type === "color" ? <input id={"q-" + q.key} type="color" value={/^#[0-9a-f]{6}$/i.test(ans[q.key]) ? ans[q.key] : "#2563eb"} onChange={(e) => set(q.key, e.target.value)} style={{ width: 70, height: 40, padding: 2 }} />
          : <input id={"q-" + q.key} type="text" required={q.required} value={ans[q.key] ?? ""} onChange={(e) => set(q.key, e.target.value)} />}
        {(q.help || q.type === "list") && <small>{q.help || "One item per line."}</small>}</div>))}
      {t.questions.length === 0 && <p className="mut">This design needs no extra answers. Change every text in the editor after it is created.</p>}
      {err && <p className="err-text" role="alert">{err}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}><button type="button" className="btn" onClick={onBack}>Cancel</button><button className="btn dark" disabled={busy}>{busy ? "Creating…" : "Create draft"}</button></div>
    </form>
  </>);
}
