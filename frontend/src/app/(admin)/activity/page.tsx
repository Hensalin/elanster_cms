"use client";
import { useEffect, useState } from "react";
import { Download, FileText, History, LogIn, Search, UserRound, Globe2 } from "lucide-react";
import { api } from "@/components/ui";
import { useSite } from "@/components/site";

type A = { id: string; action: string; summary: string; createdAt: string; user?: { name: string } | null };
// One heading per day: "Today", "Yesterday", or the date.
const dayOf = (d: Date) => { const t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  return same(d, t) ? "Today" : same(d, y) ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); };
const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const kind = (a: string) => { const k = a.split("_")[0]; return k === "LOGIN" || k === "LOGOUT" ? "login" : k === "USER" || k === "SIGNUP" ? "user" : k === "WEBSITE" || k === "GIT" ? "site" : k === "BLOG" || k === "PAGE" ? "content" : "other"; };
const ICON = { login: LogIn, user: UserRound, site: Globe2, content: FileText, other: History };
export default function Activity() {
  const [site] = useSite(); const [rows, setRows] = useState<A[] | null>(null); const [q, setQ] = useState(""); const [days, setDays] = useState("30"); const [err, setErr] = useState("");
  const qs = () => { const p = new URLSearchParams(); if (site) p.set("website", site); if (q) p.set("q", q); if (days) p.set("days", days); return p; };
  useEffect(() => { setRows(null); const t = setTimeout(() => api<A[]>("/api/v1/admin/activity?" + qs()).then(setRows).catch((e) => { setErr(e.message); setRows([]); }), q ? 250 : 0); return () => clearTimeout(t); }, [site, q, days]); // eslint-disable-line
  const csv = () => { const p = qs(); p.set("format", "csv"); window.location.href = "/api/v1/admin/activity?" + p; };
  const groups: [string, A[]][] = [];
  for (const a of rows ?? []) { const d = dayOf(new Date(a.createdAt)); const g = groups[groups.length - 1]; if (g && g[0] === d) g[1].push(a); else groups.push([d, [a]]); }
  const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  return (<div className="page-center wide">
    <div className="head cc-head"><div><h1>Activity log</h1><p>Who changed what, and when. Kept for your whole team.</p></div>
      <button className="btn" onClick={csv}><Download size={15} /> Export CSV</button></div>
    <div className="card al-card">
      <div className="al-tools">
        <label className="search"><Search size={15} aria-hidden /><input type="search" aria-label="Search activity" placeholder="Search by name, page or article…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)}><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="">All time</option></select>
      </div>
      {err && <p className="err-text" role="alert">{err}</p>}
      {!rows ? <div className="skel"><div /><div /><div /></div> : !rows.length
        ? <div className="empty-state"><div className="es-ic"><History size={28} /></div><h3>No activity</h3><p>Nothing happened in this period.</p></div>
        : groups.map(([day, list]) => <section key={day} className="al-day">
          <h3>{day}<span>{list.length}</span></h3>
          <ol>{list.map((a) => { const k = kind(a.action), I = ICON[k]; const d = new Date(a.createdAt);
            return <li key={a.id}><span className={"al-ic al-" + k} aria-hidden><I size={15} /></span>
              <div className="al-txt"><b>{cap(a.summary)}</b><small>{a.user?.name ?? "Website / system"}</small></div>
              <time dateTime={a.createdAt}>{time(d)}</time></li>; })}</ol>
        </section>)}
    </div>
  </div>);
}
