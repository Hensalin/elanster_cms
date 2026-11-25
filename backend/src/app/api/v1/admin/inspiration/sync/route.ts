import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { admin, fail, json } from "@/lib/http";
import { SYNC_FILE } from "@/lib/framerrefs";

/* Starts the Framer sync (scripts/sync-framer.mjs) from the CMS, so nobody has to run a command. Works where the CMS runs on a normal
   computer or server with internet; on hosting that stops background work (like Vercel) use GET-FRAMER-DESIGNS.bat instead. */
let run: { started: number; done: boolean; log: string[]; code: number | null } | null = null;
const count = () => { try { return Object.values(JSON.parse(readFileSync(SYNC_FILE, "utf8")) as Record<string, { name?: string }>).filter((e) => e.name).length; } catch { return 0; } };

export const GET = admin(async () => json({ running: !!run && !run.done, saved: count(), log: run?.log.slice(-6) ?? [], code: run?.code ?? null }));
export const POST = admin(async () => {
  if (run && !run.done) return json({ running: true, saved: count() });
  if (process.env.VERCEL) return fail("This must run on your own computer: double-click GET-FRAMER-DESIGNS.bat", 422);
  const r = { started: Date.now(), done: false, log: [] as string[], code: null as number | null }; run = r;
  const p = spawn(process.execPath, [path.join(process.cwd(), "scripts", "sync-framer.mjs"), "2000"], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const add = (b: Buffer) => { for (const l of b.toString().split(/\r?\n/)) if (l.trim()) { r.log.push(l.trim()); if (r.log.length > 50) r.log.shift(); } };
  p.stdout.on("data", add); p.stderr.on("data", add); p.on("close", (c) => { r.done = true; r.code = c; });
  return json({ running: true, saved: count() }, 202);
}, { superOnly: true });
