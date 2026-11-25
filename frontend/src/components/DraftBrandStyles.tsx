"use client";
import { useMemo, useState } from "react";
import { Palette } from "lucide-react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";
import { parseHex } from "@/components/colour";

type Kind = "color" | "text";
type BrandVar = { name: string; label: string; kind: Kind; fallback: string };
const KNOWN: BrandVar[] = [
  { name: "--primary", label: "Brand colour", kind: "color", fallback: "#2563eb" },
  { name: "--accent", label: "Accent colour", kind: "color", fallback: "#f26f2c" },
  { name: "--text", label: "Body text", kind: "color", fallback: "#344054" },
  { name: "--ink", label: "Headings", kind: "color", fallback: "#101828" },
  { name: "--background", label: "Page background", kind: "color", fallback: "#ffffff" },
  { name: "--bg", label: "Background (short)", kind: "color", fallback: "#ffffff" },
  { name: "--surface", label: "Card surface", kind: "color", fallback: "#f6f6f6" },
  { name: "--border", label: "Lines & borders", kind: "color", fallback: "#e4e7ec" },
  { name: "--font", label: "Body font", kind: "text", fallback: "" },
  { name: "--heading-font", label: "Heading font", kind: "text", fallback: "" },
  { name: "--radius", label: "Corner radius", kind: "text", fallback: "12px" },
  { name: "--gutter", label: "Section spacing", kind: "text", fallback: "24px" },
];

function currentVars(files: DFile[]): Record<string, string> {
  const all = files.filter((f) => !f.b64).map((f) => f.content).join("\n");
  const out: Record<string, string> = {};
  for (const m of all.matchAll(/:root\s*\{([^}]*)\}/gi)) {
    for (const part of m[1].split(";")) {
      const c = part.indexOf(":"); if (c <= 0) continue;
      const name = part.slice(0, c).trim(), value = part.slice(c + 1).trim();
      if (/^--[a-z0-9-]+$/i.test(name) && value) out[name] = value;
    }
  }
  return out;
}

/** Whole-site brand variables: changing one value updates every page at once, and History can undo it. */
export function DraftBrandStyles({ draftId, files, onApplied }: { draftId: string; files: DFile[]; onApplied: (files: DFile[], textFields: DraftFields) => void }) {
  const vars = useMemo(() => currentVars(files), [files]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const values = useMemo(() => ({ ...vars, ...edits }), [vars, edits]);
  const [busy, setBusy] = useState(""); const [err, setErr] = useState("");

  const fields = useMemo(() => {
    const names = new Set(KNOWN.map((k) => k.name));
    const extra: BrandVar[] = Object.keys(vars).filter((n) => !names.has(n) && /color|bg|background|ink|text|surface|border|line|accent|primary|brand|font|radius|space|gap|gutter/i.test(n))
      .slice(0, 12).map((n) => ({ name: n, label: n, kind: /font/i.test(n) ? "text" : "color" as Kind, fallback: "" }));
    return [...KNOWN, ...extra];
  }, [vars]);

  const save = async (name: string, value: string) => {
    setErr(""); setBusy(name);
    try {
      const r = await api(`/api/v1/admin/drafts/${draftId}/element`, { method: "PUT", body: { op: "theme", vars: { [name]: value } } });
      setEdits((v) => ({ ...v, [name]: value })); onApplied(r.files, r.textFields);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };

  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><Palette size={16} /> Brand styles</h2>
    <p className="mut" style={{ fontSize: 13, marginTop: -4, lineHeight: 1.6 }}>Change the site&apos;s colours, font and roundness everywhere at once. Values already used by this design are shown; an empty field means the design keeps its own setting.</p>
    <div style={{ display: "grid", gap: 10 }}>
      {fields.map((f) => {
        const value = values[f.name] ?? "";
        return (<div key={f.name} style={{ display: "grid", gridTemplateColumns: "130px minmax(0,1fr) auto", gap: 8, alignItems: "center" }}>
          <label htmlFor={"brand-" + f.name} style={{ fontSize: 13, color: "var(--muted)" }}>{f.label}</label>
          {f.kind === "color" ? <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="color" aria-label={`${f.label} colour picker`} value={parseHex(value || f.fallback) ?? "#2563eb"} onChange={(e) => void save(f.name, e.target.value)} style={{ width: 44, height: 34, padding: 2 }} />
            <input id={"brand-" + f.name} type="text" value={value} maxLength={120} placeholder={f.fallback || "not set"} onChange={(e) => setEdits((v) => ({ ...v, [f.name]: e.target.value }))}
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== value && (!v || !!parseHex(v))) void save(f.name, v); }} style={{ width: "100%", fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12 }} />
          </span>
            : <input id={"brand-" + f.name} type="text" value={value} maxLength={120} placeholder={f.fallback || "not set"} onChange={(e) => setEdits((v) => ({ ...v, [f.name]: e.target.value }))}
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== value) void save(f.name, v); }} style={{ width: "100%" }} />}
          {value && <button type="button" className="btn sm" disabled={!!busy} title="Use the design's original value" onClick={() => void save(f.name, "")}>Reset</button>}
        </div>);
      })}
    </div>
    <div role="status" aria-live="polite" style={{ minHeight: 16, fontSize: 12.5, marginTop: 8 }}>{busy ? <span className="mut">Saving {busy}…</span> : null}</div>
    {err && <p className="err-text" role="alert" style={{ margin: "4px 0 0" }}>{err}</p>}
  </div>);
}
