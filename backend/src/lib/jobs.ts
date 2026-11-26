import { randomUUID } from "node:crypto";

/* Background jobs for work that takes minutes (copying a website and rewriting it with the AI). A browser request that waits that long is cut off by the web server's time
   limit and shows "Something went wrong" even though the work was going well. So the request starts the job and answers at once; the screen asks how it is going every few
   seconds and opens the draft when it is done. Jobs live in memory of the running server (they are short-lived and only the person who started one can read it). */

export type Job = { id: string; userId: string; state: "running" | "done" | "error"; step: string; at: number; draftId?: string; pages?: number; notes?: string[]; error?: string };
const G = globalThis as unknown as { __cmsJobs?: Map<string, Job> };
const jobs = (G.__cmsJobs ??= new Map<string, Job>());

/** `set` lets a long job publish its draft early (draftId), so the screen can show the preview while the work goes on. */
export function startJob(userId: string, run: (step: (s: string) => void, set: (p: Partial<Pick<Job, "draftId" | "notes">>) => void) => Promise<{ draftId: string; pages?: number; notes?: string[] }>): string {
  for (const [k, j] of jobs) if (Date.now() - j.at > 2 * 3_600_000) jobs.delete(k);   // old jobs are forgotten
  const job: Job = { id: randomUUID().replace(/-/g, "").slice(0, 16), userId, state: "running", step: "Starting…", at: Date.now() };
  jobs.set(job.id, job);
  run((s) => { job.step = s; }, (p) => { Object.assign(job, p); }).then((r) => { Object.assign(job, { state: "done", step: "Done", ...r }); }).catch((e: unknown) => { Object.assign(job, { state: "error", error: (e as Error).message || "Something went wrong." }); });
  return job.id;
}
export const readJob = (id: string, userId: string): Job | null => { const j = jobs.get(id); return j && j.userId === userId ? j : null; };
