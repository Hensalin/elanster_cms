"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Loader2, X } from "lucide-react";
import { api } from "@/components/ui";

/* After Publish: a small guide in the corner that shows each step until the change is on the live website.
   1 Saved in the CMS → 2 Sent to GitHub → 3 Vercel puts it live (about 20 seconds) → 4 Live. */
type Detail = { websiteId: string; path?: string; article?: string; what?: string; pageId?: string };
type Phase = "github" | "vercel" | "live" | "same" | "error" | "direct" | "outside";
const VERCEL_SECONDS = 25;

/** Call after a successful publish. `path` = page file (e.g. "services.html"), `article` = article slug. */
export function announcePublish(d: Detail) { window.dispatchEvent(new CustomEvent<Detail>("cms-publish", { detail: d })); }

export default function PublishProgress() {
  const [job, setJob] = useState<(Detail & { started: number }) | null>(null);
  const [phase, setPhase] = useState<Phase>("github"); const [msg, setMsg] = useState(""); const [left, setLeft] = useState(VERCEL_SECONDS);
  const [url, setUrl] = useState(""); const [slow, setSlow] = useState(false); const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<Detail>).detail; setJob({ ...d, started: Date.now() }); setPhase("github"); setMsg(""); setLeft(VERCEL_SECONDS); setUrl(""); setSlow(false); };
    window.addEventListener("cms-publish", on); return () => window.removeEventListener("cms-publish", on);
  }, []);

  // Step 2: wait for the GitHub run that started after the click
  useEffect(() => {
    if (!job || phase !== "github") return;
    let tries = 0, stop = false;
    const tick = async () => {
      if (stop) return; tries++; if (tries === 8) setSlow(true);
      try {
        const s = await api<{ enabled: boolean; status: string; message: string; at: string | null; domain: string; articleDir: string }>(`/api/v1/admin/websites/${job.websiteId}/publish-status`);
        const base = (s.domain || "").replace(/\/$/, "");
        if (base) setUrl(base + "/" + (job.article ? `${s.articleDir}/${job.article}.html` : job.path && job.path !== "index.html" ? job.path : ""));
        if (!s.enabled) { setPhase("direct"); return; }
        const fresh = s.at && +new Date(s.at) >= job.started - 3000 && s.status !== "RUNNING";
        if (fresh) {
          if (s.status === "FAILED") { setPhase("error"); setMsg(s.message); return; }
          // This page's file was changed on GitHub by someone else (e.g. a developer): it was left untouched, so say so.
          if (s.status === "WARN" && job.path && job.pageId && s.message.includes(`${job.path}: changed in Git outside`)) { setMsg(s.message); setPhase("outside"); return; }
          if (/nothing to change/i.test(s.message)) { setPhase("same"); return; }
          setMsg(s.status === "WARN" ? s.message : ""); setPhase("vercel"); return;
        }
      } catch { /* try again */ }
      if (tries < 45) timer.current = setTimeout(tick, 2000); else { setPhase("error"); setMsg("This is taking longer than usual."); }
    };
    timer.current = setTimeout(tick, 1200);
    return () => { stop = true; if (timer.current) clearTimeout(timer.current); };
  }, [job, phase]);

  // Step 3: Vercel builds (about 20 seconds)
  useEffect(() => {
    if (phase !== "vercel") return;
    if (left <= 0) { setPhase("live"); return; }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000); return () => clearTimeout(t);
  }, [phase, left]);

  // While a publish is on its way, editors lock their Publish button ("Publishing…"); it comes back when it is done.
  useEffect(() => {
    const busy = !!job && (phase === "github" || phase === "vercel");
    const w = window as unknown as { __cmsPublishing?: string };
    w.__cmsPublishing = busy && job ? job.websiteId : "";
    window.dispatchEvent(new CustomEvent("cms-publishing", { detail: { websiteId: job?.websiteId ?? "", busy } }));
  }, [job, phase]);
  // All done: the editor preview reloads once to show the published page, and the card closes after 5 seconds (unless the mouse is on it).
  useEffect(() => {
    if (job && ["live", "same"].includes(phase)) window.dispatchEvent(new CustomEvent("cms-files-sent", { detail: { websiteId: job.websiteId } }));
  }, [phase]); // eslint-disable-line
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!job || hover || !["live", "same", "direct"].includes(phase)) return;
    const t = setTimeout(() => setJob(null), 5000); return () => clearTimeout(t);
  }, [phase, hover, job]);

  if (!job) return null;
  const done = (p: Phase[]) => p.includes(phase);
  // Bring in the GitHub version of the page (keeps every CMS change), then publish again.
  const takeLatest = async () => {
    if (!job?.pageId) return;
    setBusy(true);
    try {
      await api(`/api/v1/admin/websites/${job.websiteId}/sync-pages`, { method: "POST" });
      const started = Date.now();
      await api(`/api/v1/admin/pages/${job.pageId}/publish`, { method: "POST", body: { action: "publish" } });
      setJob({ ...job, started }); setMsg(""); setSlow(false); setPhase("github");
    } catch (e) { setPhase("error"); setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const Row = ({ state, title, sub }: { state: "done" | "now" | "wait" | "bad"; title: string; sub?: string }) => (
    <li className={"pp-row pp-" + state}><span className="pp-ic">{state === "done" ? <Check size={13} /> : state === "now" ? <Loader2 size={13} className="spin" /> : state === "bad" ? <X size={13} /> : null}</span>
      <div><b>{title}</b>{sub && <small>{sub}</small>}</div></li>);
  const pct = phase === "vercel" ? Math.round(((VERCEL_SECONDS - left) / VERCEL_SECONDS) * 100) : done(["live", "same"]) ? 100 : 0;
  const open = url ? <a className="btn sm dark" href={url + (url.includes("?") ? "&" : "?") + "v=" + Date.now()} target="_blank" rel="noreferrer"><ExternalLink size={13} /> View on website</a> : null;

  return (<div className="pp" role="status" aria-live="polite" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
    <div className="pp-head"><b>{phase === "live" || phase === "same" ? "All done!" : phase === "error" ? "Something went wrong" : phase === "outside" ? "One more step" : phase === "direct" ? "All done!" : "Publishing your changes…"}</b>
      <button className="icon-btn" onClick={() => setJob(null)} aria-label="Close"><X size={14} /></button></div>
    {job.what && <p className="pp-what">{job.what}</p>}
    {phase === "direct" ? <p className="pp-note">Your changes are saved and already on your website.</p> : <ol className="pp-steps">
      <Row state="done" title="Changes saved" />
      <Row state={phase === "github" ? "now" : phase === "error" || phase === "outside" ? "bad" : "done"} title="Preparing your page" sub={phase === "outside" ? "This page was also changed on GitHub (for example by a developer), so it was not updated yet. Press the button below to bring in that version and add your changes on top." : phase === "error" ? "Your changes are safe. Please press Publish again in a minute." : phase === "same" ? "Your website already shows this version." : phase === "github" && slow ? "Taking a little longer than usual. Please keep this page open…" : undefined} />
      {phase !== "same" && phase !== "outside" && <Row state={phase === "vercel" ? "now" : phase === "live" ? "done" : "wait"} title="Going live" sub={phase === "vercel" ? `About ${left} seconds left…` : "Takes about 20 seconds"} />}
      <Row state={done(["live", "same"]) ? "done" : "wait"} title="Live on your website" sub={done(["live", "same"]) ? "Still see the old version? Press Ctrl + F5." : undefined} />
    </ol>}
    {phase === "error" && msg && <details className="pp-tech"><summary>Details for your website manager</summary><small>{msg}</small></details>}
    {phase !== "error" && phase !== "direct" && phase !== "outside" && <div className="pp-bar"><span style={{ width: (phase === "github" ? 15 : pct) + "%" }} /></div>}
    <div className="pp-foot">{phase === "outside" ? <button className="btn sm orange" disabled={busy} onClick={takeLatest}>{busy ? "Updating…" : "Update and publish"}</button> : phase === "error" ? <button className="btn sm" onClick={() => setJob(null)}>Close</button> : open}</div>
  </div>);
}

/** True while a publish of this website is still on its way (the Publish button waits until it is done). */
export function usePublishing(websiteId?: string) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!websiteId) return;
    const w = window as unknown as { __cmsPublishing?: string };
    setBusy(w.__cmsPublishing === websiteId);
    const on = (e: Event) => { const d = (e as CustomEvent<{ websiteId: string; busy: boolean }>).detail; setBusy(d.busy && d.websiteId === websiteId); };
    window.addEventListener("cms-publishing", on); return () => window.removeEventListener("cms-publishing", on);
  }, [websiteId]);
  return busy;
}
