"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download, Monitor, Smartphone, Sparkles, Tablet } from "lucide-react";
import { api, useToast } from "@/components/ui";
import { Wizard, type Q } from "@/components/TemplateWizard";
import { TemplateCard, QuickPreview } from "@/components/market/TemplateCard";
import { pretty, priceText, prevUrl, type Card } from "@/lib/gallery";

type Detail = Card & { questions: Q[]; files: { path: string; bytes: number }[]; similar: Card[]; licence: string };
const DEV = { desktop: "100%", tablet: "820px", mobile: "390px" } as const;

/** One template: large live preview (desktop, tablet, phone), every page, price, creator, licence, source files, actions and related templates. */
export default function TemplatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params); const router = useRouter(); const { toast, el } = useToast();
  const [t, setT] = useState<Detail | null>(null); const [dev, setDev] = useState<keyof typeof DEV>("desktop"); const [page, setPage] = useState("index.html"); const [use_, setUse] = useState(false); const [quick, setQuick] = useState<Card | null>(null);
  useEffect(() => { setT(null); setPage("index.html"); api(`/api/v1/admin/templates/detail/${slug}`).then(setT).catch((e) => toast(e.message, true)); }, [slug]); // eslint-disable-line
  if (!t) return <div className="mk">{el}<div className="skel" aria-busy="true"><div /><div /></div></div>;
  if (use_) return <><Wizard t={t} onBack={() => setUse(false)} onDone={(id) => { toast("Draft created"); router.push(`/drafts/${id}`); }} />{el}</>;
  const pages = t.files.filter((f) => f.path.endsWith(".html"));
  return (<div className="mk">
    <Link className="mk-link" href="/templates" style={{ display: "inline-block", margin: "6px 0 18px" }}><ArrowLeft size={14} style={{ verticalAlign: -2 }} /> All templates</Link>
    <span className="mk-eyebrow" style={{ display: "block" }}>{pretty(t.category)} · {pretty(t.style)}</span>
    <h1 style={{ fontSize: "clamp(2rem,4.4vw,3.4rem)", margin: "12px 0 8px" }}>{t.name}</h1><p style={{ color: "var(--muted)", maxWidth: 720, margin: "0 0 26px" }}>{t.description}</p>
    <div className="mk-detail">
      <div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
          {([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([d, I]) => <button key={d} className={"mk-chip" + (dev === d ? " on" : "")} aria-pressed={dev === d} onClick={() => setDev(d)}><I size={14} style={{ verticalAlign: -2 }} /> {pretty(d)}</button>)}
          <span style={{ flex: 1 }} />{pages.map((f) => <button key={f.path} className={"mk-chip" + (page === f.path ? " on" : "")} onClick={() => setPage(f.path)}>{f.path}</button>)}
        </div>
        <div className="mk-frame"><iframe key={page} src={prevUrl(t.slug, page)} title="Template preview" style={{ width: DEV[dev] }} /></div>
      </div>
      <aside className="mk-buy">
        <div className="big">{priceText(t.price)}</div><small className="mut">{t.price ? "Premium layout. Display price only; using it in this CMS costs nothing." : "Free to use and change."}</small>
        <button className="btn dark" onClick={() => setUse(true)}><Sparkles size={15} /> Customise &amp; use</button>
        <a className="btn" href={`/api/v1/admin/templates/download/${t.slug}`}><Download size={15} /> Download ZIP</a>
        <dl className="mk-dl"><dt>Creator</dt><dd>{t.creator}</dd><dt>Category</dt><dd><Link href={`/templates/c/${t.category}`} style={{ textDecoration: "underline" }}>{pretty(t.category)}</Link></dd><dt>Style</dt><dd>{pretty(t.style)}</dd><dt>Added</dt><dd>{t.added}</dd><dt>Licence</dt><dd>{t.licence}</dd></dl>
        <div className="mk-tags">{t.tags.map((x) => <span key={x}>{x}</span>)}</div>
        <small className="mut"><b>Source files</b><br />{t.files.map((f) => `${f.path} (${(f.bytes / 1024).toFixed(1)} KB)`).join(" · ")}</small>
        <small className="mut">Responsive. Plain HTML5, CSS3 and JavaScript: mobile menu, scroll reveal, animated counters.</small>
      </aside>
    </div>
    {t.similar.length > 0 && <section className="mk-sec" style={{ marginTop: 64 }}><div className="mk-sec-head"><h2>More {pretty(t.category)} templates</h2></div>
      <div className="mk-grid">{t.similar.slice(0, 4).map((s) => <TemplateCard key={s.slug} t={s} onQuick={setQuick} />)}</div></section>}
    {quick && <QuickPreview t={quick} onClose={() => setQuick(null)} />}{el}
  </div>);
}
