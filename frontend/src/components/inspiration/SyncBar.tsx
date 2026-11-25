"use client";
import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { api } from "@/components/ui";

/** Loads more real designs from Framer (up to 2,000). Runs on the CMS server and shows its progress; the page refreshes when it is done. */
export function SyncBar() {
  const [s, setS] = useState<{ running: boolean; saved: number; log: string[]; code: number | null } | null>(null); const [err, setErr] = useState("");
  const poll = () => api("/api/v1/admin/inspiration/sync").then(setS).catch(() => {});
  useEffect(() => { poll(); }, []);
  useEffect(() => { if (!s?.running) return; const t = setInterval(poll, 5000); return () => clearInterval(t); }, [s?.running]);
  // reload once when a sync this page watched finishes; a sync that had already finished before the page opened must not reload it (that looped forever)
  const wasRunning = useRef(false);
  useEffect(() => {
    if (s?.running) { wasRunning.current = true; return; }
    if (s && wasRunning.current && s.code === 0) { wasRunning.current = false; const t = setTimeout(() => location.reload(), 1500); return () => clearTimeout(t); }
  }, [s?.running]); // eslint-disable-line
  if (!s || (s.saved >= 1900 && !s.running)) return null;
  const start = async () => { setErr(""); try { setS(await api("/api/v1/admin/inspiration/sync", { method: "POST" }).then(() => ({ ...s, running: true }))); } catch (e) { setErr((e as Error).message); } };
  return (<div className="card" style={{ margin: "0 0 18px", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
    <div style={{ flex: 1, minWidth: 240 }}>
      {s.running ? <><b>Loading Framer designs… {s.saved} saved so far</b><br /><small className="mut">This takes 30 to 60 minutes. You can keep working; new designs appear as they arrive. {s.log.at(-1)}</small></>
        : <><b>{s.saved ? `${s.saved} extra Framer designs loaded.` : "Load up to 2,000 Framer designs"}</b><br /><small className="mut">Reads Framer's public marketplace pages (name, creator, category, live preview). No template files are copied.</small></>}
      {err && <p className="err-text" role="alert" style={{ margin: "6px 0 0" }}>{err}</p>}
    </div>
    {!s.running && <button className="btn dark" onClick={start}><Download size={15} /> {s.saved ? "Continue loading" : "Load 2,000 designs"}</button>}
  </div>);
}
