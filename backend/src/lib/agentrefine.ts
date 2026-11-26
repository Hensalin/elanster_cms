import type { DraftFile } from "@/db/schema";
import type { z } from "zod";
import type { briefSchema } from "./aibrief";
import type { AIImage } from "./ai";
import { agentProvider, runAgent, type Tool } from "./agent";
import { checkFiles } from "./aisite";
import { MASTER_SYSTEM } from "./masterprompt";
import { ANTI_SLOP, FUNCTIONAL, TESTING } from "./prompts";
import { probeSite, type Check } from "./sitecheck";
import { preserved } from "./finalverify";
import { renderCheck } from "./rendercheck";
import { enforceBrand } from "./brand";
import { bindContacts } from "./contactbind";

/* Agent refinement: after the site is built, an agent with tools looks at it the way a person would. It lists and reads the files, runs the checks, takes
   screenshots at phone, tablet and desktop widths, looks at the reference's cover picture, fixes the biggest differences with write_file, and looks again.
   Its work is kept only when the checks really improved; the deterministic repairs (brand colour, the client's contacts) are applied again afterwards. */

type Brief = z.infer<typeof briefSchema>;
const isVendor = (p: string) => /^(js|css)\/vendor\//.test(p);
const score = (cs: Check[]) => cs.reduce((n, c) => n + (c.status === "fail" ? 3 : c.status === "warn" ? 1 : 0), 0);
const EDITABLE = /^(index\.html|[a-z0-9][a-z0-9-]*\.html|css\/[a-z0-9._-]+\.css|js\/[a-z0-9._-]+\.js)$/i;
const brief4 = (b: Brief) => b as Parameters<typeof probeSite>[1];

export const agentEnabled = () => process.env.AGENT_REFINE !== "0" && !!agentProvider();

const AGENT_RULES = `You are now refining a website that was already built. You work with tools, like a person at a computer.
Method: 1) list_files and run_checks. 2) render_screenshot at 390 and at 1440 (and 768 when layout is in doubt) and show_reference; compare them honestly: layout, spacing, type, colour, picture crops, what the phone shows. 3) Fix the biggest problems first with write_file (always the COMPLETE new file). 4) run_checks and render_screenshot again to confirm. 5) Stop when the checks have no fail and the site is close to the reference, or after the steps allowed. Finish with 3 to 6 plain sentences: what you fixed, what is still different, what you could not fix.
Rules: change only what a problem or a visible difference requires. Never change the client's facts, names, times, phone, email, address or the brand colour. Never invent content. Never add external scripts or stylesheets. Never touch files under js/vendor or css/vendor. Keep every page, link and form working.`;

export type AgentRefineResult = { files: DraftFile[]; notes: string[] };

export async function agentRefine(files: DraftFile[], brief: Brief, o: { system?: string; refName: string; facts?: string; cover?: AIImage; screens?: AIImage[]; render?: boolean; maxSteps?: number; onStep?: (s: string) => void }): Promise<AgentRefineResult> {
  const notes: string[] = []; const state = { files }; const doRender = o.render !== false;
  const text = () => state.files.filter((f) => !f.b64);
  const tools: Tool[] = [
    { name: "list_files", description: "List every file of the website with its size.", parameters: { type: "object", properties: {} },
      run: async () => ({ text: state.files.map((f) => `${f.path} (${f.b64 ? "picture" : `${f.content.length} chars`})`).join("\n") }) },
    { name: "read_file", description: "Read one text file of the website.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      run: async (a) => { const f = text().find((x) => x.path === String(a.path)); if (!f) return { text: `No text file called ${String(a.path)}.` }; return { text: f.content.length > 60_000 ? f.content.slice(0, 60_000) + "\n[cut: file is longer]" : f.content }; } },
    { name: "write_file", description: "Replace one HTML, CSS or JS file with its COMPLETE new content. Rejected if it breaks the site's rules.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
      run: async (a) => {
        const path = String(a.path), content = String(a.content ?? "");
        if (!EDITABLE.test(path) || isVendor(path)) return { text: `You may only write the site's own html, css and js files (not ${path}).` };
        if (!content.trim()) return { text: "Empty content was rejected." };
        const next = state.files.some((f) => f.path === path) ? state.files.map((f) => (f.path === path ? { ...f, content } : f)) : [...state.files, { path, content }];
        const ok = checkFiles(next.filter((f) => !f.b64 && !isVendor(f.path)).map((f) => ({ path: f.path, content: f.content })));
        if (!ok.ok) return { text: `Rejected: ${ok.error}` };
        state.files = next; return { text: `Saved ${path} (${content.length} chars).` };
      } },
    { name: "run_checks", description: "Run the site's full check (pages, links, phone layout, motion, content, brand colour, contrast, contacts, AI look). Returns what is not ok.", parameters: { type: "object", properties: {} },
      run: async () => { const cs = probeSite(state.files, brief4(brief)); const bad = cs.filter((c) => c.status !== "ok"); return { text: `Problem points: ${score(cs)}.\n` + (bad.length ? bad.map((c) => `- [${c.status}] ${c.id}: ${c.label}. ${c.detail}`).join("\n") : "All checks are ok.") }; } },
    { name: "render_screenshot", description: "Open the home page in a real browser at a width and return a screenshot of the first screen plus any measured problems (sideways scroll, broken pictures, low contrast, errors).", parameters: { type: "object", properties: { width: { type: "number", description: "390 (phone), 768 (tablet) or 1440 (desktop)" } }, required: ["width"] },
      run: async (a) => {
        if (!doRender) return { text: "Screenshots are not available on this server. Use run_checks and reading the files instead." };
        const r = await renderCheck(state.files, { shots: true, deep: false });
        if (!r.available) return { text: "No browser is installed on this server, so no screenshot can be taken. Use run_checks and the files." };
        const want = [390, 768, 1440].reduce((p, c) => (Math.abs(c - Number(a.width)) < Math.abs(p - Number(a.width)) ? c : p), 1440);
        const shot = r.screenshots.find((s) => s.width === want) ?? r.screenshots.find((s) => s.dataUrl);
        const issues = r.checks.filter((c) => c.status !== "ok").map((c) => `- [${c.status}] ${c.label}: ${c.detail}`).join("\n");
        return { text: `Screenshot of the home page at ${shot?.width ?? want}px (first screen).\n${issues || "No rendering problems measured."}`, images: shot?.dataUrl ? [{ type: "image/png", b64: shot.dataUrl.split(",")[1] }] : [] };
      } },
    { name: "show_reference", description: "Show the reference website's cover picture and the design facts read from it, to compare against.", parameters: { type: "object", properties: {} },
      run: async () => ({ text: `Reference: ${o.refName}\n${o.facts || "(no design facts could be read)"}`, images: [...(o.cover ? [o.cover] : []), ...(o.screens ?? [])].slice(0, 5) }) },
  ];

  const task = `Refine the website for the client "${brief.name}". Reference to compare with: ${o.refName}. Steps allowed: ${o.maxSteps ?? 14}.\nThe client's brand colour is ${brief.color}.`;
  const res = await runAgent({ system: `${o.system ?? MASTER_SYSTEM}\n\n${AGENT_RULES}\n\n${TESTING}\n\n${FUNCTIONAL}\n\n${ANTI_SLOP}`, task, tools, maxSteps: o.maxSteps ?? 14, onStep: o.onStep, deadlineMs: 8 * 60_000 });
  if (res.error) { notes.push(`The refinement agent stopped: ${res.error}`); }
  const wrote = res.calls.filter((c) => c.name === "write_file").length;
  if (!wrote) { notes.push(`Refinement agent ran ${res.calls.length} tool call(s) and changed nothing.${res.text ? ` ${res.text.slice(0, 300)}` : ""}`); return { files, notes }; }

  // the checks that cannot be trusted to a model run again, then the pass is kept only if the site really got better
  const repair = (fs: DraftFile[]) => { let r = fs; if (/^#[0-9a-f]{6}$/i.test(brief.color ?? "")) r = enforceBrand(r, brief.color).files; return bindContacts(r, brief).files; };
  const out = repair(state.files);
  const base = score(probeSite(repair(files), brief4(brief)));   // the same repairs on the untouched site, so only the agent's own work is judged
  const after = score(probeSite(out, brief4(brief)));
  if (after > base) { notes.push(`The refinement agent's changes made the checks worse (${base} to ${after}), so they were not used.`); return { files, notes }; }
  // a better score is not enough: the pass must also keep the pages, forms, links, the client's facts, the brand colour and the text
  const lost = preserved(files, out, brief);
  if (lost.length) { notes.push(`The refinement agent's changes were not used because they ${lost.join(", ")}.`); return { files, notes }; }
  notes.push(`Refinement agent: ${wrote} file write(s) over ${res.steps} step(s); problem points ${base} to ${after}.${res.text ? ` ${res.text.slice(0, 400)}` : ""}`);
  return { files: out, notes };
}
