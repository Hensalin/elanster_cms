"use client";
import { useEffect, useMemo, useState } from "react";
import { Headphones, Image as ImageIcon, LayoutTemplate, Minus, MousePointerClick, Music, Plus, Podcast, Search, Share2, SquarePlay, Video, MoveVertical, type LucideIcon } from "lucide-react";
import { api, useToast } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";
import type { DraftFields } from "@/components/DraftTextEditor";
import type { PageSection } from "@/components/useSections";
import { Thumb } from "@/components/Thumb";

type Variant = { id: string; name: string; description: string; html?: string };
type SectionType = { key: string; label: string; variants: Variant[] };
type Field = { key: string; label: string; type: "text" | "url" | "select"; placeholder?: string; options?: string[]; default?: string };
type ElementType = SectionType & { category: string; hint: string; fields: Field[] };
type Meta = { types: SectionType[]; elements: ElementType[] };
type Sel = { kind: "cat"; key: string } | { kind: "sec"; key: string };

const CATS = ["Media", "Social", "Buttons", "Utility"];
const ICON: Record<string, LucideIcon> = { image: ImageIcon, youtube: SquarePlay, vimeo: Video, spotify: Music, soundcloud: Headphones, applemusic: Music, podcasts: Podcast, social: Share2, button: MousePointerClick, divider: Minus, spacer: MoveVertical };

/** The first stylesheet the page links to, so each section style can be previewed in the site's own colours and fonts. */
function siteCss(files: DFile[], page: string): string {
  const html = files.find((f) => f.path === page)?.content ?? "";
  const href = html.match(/<link[^>]+rel=["']?stylesheet[^>]*>/i)?.[0].match(/href=["']([^"']+)["']/i)?.[1];
  if (!href || /^([a-z]+:|\/\/)/i.test(href)) return "";
  const dir = page.includes("/") ? page.slice(0, page.lastIndexOf("/") + 1) : ""; const out: string[] = [];
  for (const s of (dir + href.split(/[?#]/)[0]).split("/")) { if (s === "." || s === "") continue; if (s === "..") out.pop(); else out.push(s); }
  return (files.find((f) => f.path === out.join("/") && !f.b64)?.content ?? "").slice(0, 60_000);
}

/** The insert picker, laid out like Framer's Elements panel: groups on the left (with search), a grid of tiles on the right. Pick a tile,
    fill in its details if it has any, pick a style, and it is added right after the section you choose. Opened from the card on the
    draft screen, or from "+ Add section" between two sections in the preview. Every addition is one step in History. */
export function AddSection({ draftId, activePath, files, sections, onAdded, presetAfter = null, onClose }: {
  draftId: string; activePath: string; files: DFile[]; sections: PageSection[] | null; onAdded: (files: DFile[], textFields: DraftFields) => void;
  presetAfter?: number | null; onClose?: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (onClose) return <Panel {...{ draftId, activePath, files, sections, onAdded, presetAfter, onClose }} />;
  return (<div className="card">
    <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><LayoutTemplate size={16} /> Add to the page</h2>
    <p className="mut" style={{ marginTop: -6, fontSize: 13 }}>Sections, pictures, videos, music, social links, buttons and more. In the preview you can also hover the line between two sections and press <b>+ Add section</b>.</p>
    <button type="button" className="btn dark" onClick={() => setOpen(true)}><Plus size={14} /> Add to {activePath}</button>
    {open && <Panel {...{ draftId, activePath, files, sections, onAdded }} presetAfter={null} onClose={() => setOpen(false)} />}
  </div>);
}

function Panel({ draftId, activePath, files, sections, onAdded, presetAfter, onClose }: {
  draftId: string; activePath: string; files: DFile[]; sections: PageSection[] | null; onAdded: (files: DFile[], textFields: DraftFields) => void; presetAfter: number | null; onClose: () => void;
}) {
  const { toast, el } = useToast();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [sel, setSel] = useState<Sel>({ kind: "cat", key: "Media" }); const [elm, setElm] = useState<string | null>(null);
  const [q, setQ] = useState(""); const [after, setAfter] = useState<string>(presetAfter === null ? "end" : String(presetAfter));
  const [vals, setVals] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState("");
  useEffect(() => { api(`/api/v1/admin/drafts/${draftId}/sections`).then((r: Meta) => setMeta(r)).catch((e) => setErr(e.message)); }, [draftId]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const css = useMemo(() => siteCss(files, activePath), [files, activePath]);

  const add = async (kind: "section" | "element", type: string, variant: string, params: Record<string, string>) => {
    setErr(""); setBusy(variant);
    try {
      const r = await api(`/api/v1/admin/drafts/${draftId}/sections`, { method: "PUT", body: { file: activePath, kind, type, variant, params, after: after === "end" ? undefined : Number(after) } });
      onAdded(r.files, r.textFields); toast(kind === "element" ? "Added. Click it in the preview to change it." : "Added. Click its text in the preview to personalise it."); onClose();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const query = q.trim().toLowerCase();
  const places = (sections ?? []).filter((s) => s.kind !== "footer");
  const el0 = meta?.elements.find((t) => t.key === elm) ?? null;
  const tiles = meta ? (query
    ? [...meta.elements.filter((t) => t.label.toLowerCase().includes(query) || t.category.toLowerCase().includes(query)).map((t) => ({ k: "el" as const, key: t.key, label: t.label, sub: t.category })),
       ...meta.types.filter((t) => t.label.toLowerCase().includes(query)).map((t) => ({ k: "sec" as const, key: t.key, label: t.label, sub: "Section" }))]
    : sel.kind === "cat" ? meta.elements.filter((t) => t.category === sel.key).map((t) => ({ k: "el" as const, key: t.key, label: t.label, sub: "" })) : []) : [];
  const curSec = sel.kind === "sec" && !query ? meta?.types.find((t) => t.key === sel.key) : undefined;
  const pickTile = (t: { k: "el" | "sec"; key: string }) => { setErr(""); if (t.k === "el") { setElm(t.key); if (query) { const c = meta?.elements.find((x) => x.key === t.key)?.category ?? "Media"; setSel({ kind: "cat", key: c }); setQ(""); } } else { setSel({ kind: "sec", key: t.key }); setElm(null); setQ(""); } };
  const setVal = (type: string, k: string, v: string) => setVals((o) => ({ ...o, [type]: { ...o[type], [k]: v } }));
  const paramsFor = (t: ElementType) => Object.fromEntries(t.fields.map((f) => [f.key, vals[t.key]?.[f.key] ?? f.default ?? ""]));

  const side = (active: boolean): React.CSSProperties => ({ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", border: 0, borderRadius: 8, background: active ? "var(--soft, #f3f4f6)" : "none", color: "var(--ink)", fontWeight: active ? 650 : 400, fontSize: 14, cursor: "pointer" });
  const head: React.CSSProperties = { fontSize: 11, letterSpacing: ".06em", color: "var(--muted)", padding: "12px 10px 4px", textTransform: "uppercase" };
  return (<div role="dialog" aria-modal="true" aria-labelledby="ins-h" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 50, display: "grid", placeItems: "center", padding: 16 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <style>{`.ins{display:grid;grid-template-columns:210px minmax(0,1fr);gap:0;min-height:0}@media(max-width:720px){.ins{grid-template-columns:minmax(0,1fr)}.ins-side{border-right:0!important;border-bottom:1px solid var(--line);max-height:170px}}.ins-tile:hover{background:var(--soft,#f3f4f6)}`}</style>
    <div className="card" style={{ width: "min(1000px, 100%)", height: "min(720px, 92vh)", display: "flex", flexDirection: "column", padding: 0, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}>
        <h2 id="ins-h" style={{ margin: 0, fontSize: 18 }}>Add to {activePath}</h2>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginLeft: "auto" }}>Where
          <select value={after} onChange={(e) => setAfter(e.target.value)} aria-label="Where to add it" style={{ maxWidth: 240 }}>
            <option value="end">At the end of the page</option>{places.map((s) => <option key={s.index} value={s.index}>After “{s.label}”</option>)}</select></label>
        <button type="button" className="btn sm" onClick={onClose} autoFocus>Close</button>
      </div>
      <div className="ins" style={{ flex: 1, overflow: "hidden" }}>
        <nav className="ins-side" aria-label="Groups" style={{ borderRight: "1px solid var(--line)", overflow: "auto", padding: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 8px", margin: "2px 2px 6px" }}><Search size={14} aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search elements and sections" style={{ border: 0, outline: 0, background: "none", font: "inherit", fontSize: 14, width: "100%", color: "inherit" }} /></label>
          <div style={head}>Elements</div>
          {CATS.map((c) => <button key={c} type="button" style={side(sel.kind === "cat" && sel.key === c && !query)} aria-current={sel.kind === "cat" && sel.key === c && !query} onClick={() => { setSel({ kind: "cat", key: c }); setElm(null); setQ(""); }}>{c}</button>)}
          <div style={head}>Sections</div>
          {meta?.types.map((t) => <button key={t.key} type="button" style={side(sel.kind === "sec" && sel.key === t.key && !query)} aria-current={sel.kind === "sec" && sel.key === t.key && !query} onClick={() => { setSel({ kind: "sec", key: t.key }); setElm(null); setQ(""); }}>{t.label}</button>)}
        </nav>
        <div style={{ overflow: "auto", padding: 16 }}>
          {!meta ? <p className="mut" style={{ margin: 0 }}>{err || "Loading…"}</p> : <>
            {tiles.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: 10, marginBottom: 18 }}>
              {tiles.map((t) => { const I = t.k === "el" ? ICON[t.key] ?? Plus : LayoutTemplate; const on = t.k === "el" && elm === t.key;
                return (<button key={t.k + t.key} type="button" className="ins-tile" aria-pressed={on} onClick={() => pickTile(t)} style={{ display: "grid", justifyItems: "center", gap: 8, padding: "18px 8px 12px", border: on ? "2px solid var(--ink)" : "1px solid var(--line)", borderRadius: 14, background: "none", color: "var(--ink)", cursor: "pointer", fontSize: 13 }}>
                  <I size={26} strokeWidth={1.6} aria-hidden="true" /><span>{t.label}</span>{t.sub && <small className="mut">{t.sub}</small>}</button>); })}</div>}
            {query && !tiles.length && <p className="mut" style={{ margin: 0 }}>Nothing matches “{q}”.</p>}
            {el0 && <section aria-label={`${el0.label} details`}>
              <h3 style={{ margin: "0 0 4px" }}>{el0.label}</h3>{el0.hint && <p className="mut" style={{ margin: "0 0 12px", fontSize: 13 }}>{el0.hint}</p>}
              {el0.fields.length > 0 && <div style={{ display: "grid", gap: 8, marginBottom: 14, maxWidth: 520 }}>{el0.fields.map((f) => (<div className="field" key={el0.key + f.key} style={{ margin: 0 }}>
                <label htmlFor={`f-${el0.key}-${f.key}`}>{f.label}</label>
                {f.type === "select"
                  ? <select id={`f-${el0.key}-${f.key}`} value={vals[el0.key]?.[f.key] ?? f.default ?? f.options?.[0]} onChange={(e) => setVal(el0.key, f.key, e.target.value)}>{f.options?.map((o) => <option key={o} value={o}>{o[0].toUpperCase() + o.slice(1)}</option>)}</select>
                  : <input id={`f-${el0.key}-${f.key}`} type={f.type === "url" ? "url" : "text"} inputMode={f.type === "url" ? "url" : undefined} autoComplete="off" spellCheck={false} maxLength={300}
                      value={vals[el0.key]?.[f.key] ?? f.default ?? ""} placeholder={f.placeholder} onChange={(e) => setVal(el0.key, f.key, e.target.value)} />}</div>))}
                {el0.key === "social" && <small className="mut">Fill in only the networks you use. Empty ones are left out.</small>}</div>}
              <div style={{ display: "grid", gap: 10, maxWidth: 520 }}>{el0.variants.map((v) => <VariantRow key={v.id} v={v} busy={busy} onAdd={() => add("element", el0.key, v.id, paramsFor(el0))} />)}</div>
            </section>}
            {curSec && <section aria-label={`${curSec.label} styles`}>
              <h3 style={{ margin: "0 0 12px" }}>{curSec.label}</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>{curSec.variants.map((v) => (<div key={v.id}>
                {v.html && <Thumb title={`${v.name} preview`} height={120} doc={`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body style="margin:0">${v.html}</body></html>`} />}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 8 }}><div style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{v.name}</b><div className="mut" style={{ fontSize: 12.5 }}>{v.description}</div></div>
                  <button type="button" className="btn sm" disabled={!!busy} onClick={() => add("section", curSec.key, v.id, {})}><Plus size={13} /> {busy === v.id ? "Adding…" : "Add"}</button></div></div>))}</div>
            </section>}
            {!query && sel.kind === "cat" && !el0 && tiles.length > 0 && <p className="mut" style={{ margin: 0, fontSize: 13 }}>Pick one to see its styles.</p>}
            {err && <p className="err-text" role="alert">{err}</p>}
          </>}
        </div>
      </div>
      {el}
    </div></div>);
}

function VariantRow({ v, busy, onAdd }: { v: Variant; busy: string | null; onAdd: () => void }) {
  return (<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px" }}>
    <div style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{v.name}</b><div className="mut" style={{ fontSize: 12.5 }}>{v.description}</div></div>
    <button type="button" className="btn sm" disabled={!!busy} onClick={onAdd}><Plus size={13} /> {busy === v.id ? "Adding…" : "Add"}</button>
  </div>);
}
