import type { DraftFile } from "@/db/schema";
import { probeSite } from "./sitecheck";
import { LIBS } from "./techcatalog";

/* The final delivery report, written from the files and the real checks (no AI): what was made, what works, what is missing, where pictures came from, what
   was not done, and how to edit and publish. It states only what the code can see. */

type Brief = Parameters<typeof probeSite>[1];

export type ReportExtras = { gaps?: { severity: string; what: string; ref: string; mine: string }[]; behaviour?: { checks: { status: string; label: string; detail: string }[]; ran: string[] }; verify?: { status: string; label: string; detail: string }[]; render?: { available: boolean; checks: { status: string; label: string; detail: string }[]; ran?: string[]; notRun?: string[] }; backend?: { required: boolean; integrations: string[]; outputType: string } };

export function deliveryReport(files: DraftFile[], brief: Brief, notes: string[], pages: { file: string; name: string }[], x: ReportExtras = {}): string {
  const checks = probeSite(files, brief);
  const by = (s: string) => checks.filter((c) => c.status === s);
  const credits = files.find((f) => f.path === "images/CREDITS.txt");
  const libs = files.filter((f) => /^js\/vendor\//.test(f.path)).map((f) => f.path.replace("js/vendor/", ""));
  const questions = notes.filter((n) => /^Questions for the client/.test(n)).map((n) => n.replace(/^Questions for the client[^:]*:\s*/, ""));
  const other = notes.filter((n) => !/^Questions for the client/.test(n));
  const L: string[] = [];
  L.push("PAGES", ...pages.map((p) => `- ${p.name} (${p.file})`));
  L.push("", `FILES (${files.length})`, ...files.filter((f) => !f.b64).map((f) => `- ${f.path}`), `- ${files.filter((f) => f.b64).length} picture file(s) in images/`);
  L.push("", "WHAT WORKS (checked from the files)", ...by("ok").map((c) => `- ${c.label}`));
  L.push("", "NEEDS ATTENTION", ...(by("fail").length + by("warn").length ? [...by("fail"), ...by("warn")].map((c) => `- ${c.label}: ${c.detail}`) : ["- nothing found by the checks"]));
  L.push("", "MISSING INFORMATION FROM THE CLIENT", ...(questions.length ? questions.map((q) => `- ${q}`) : ["- none reported"]));
  L.push("", "PICTURES", `- ${credits ? credits.content.replace(/\r?\n+/g, " ").slice(0, 300) : "no online pictures were used"}`);
  const usedLibs = LIBS.filter((l) => l.js.some((u) => libs.includes(u.split("/").pop()!)));
  L.push("", "LIBRARIES AND LICENCES", ...(usedLibs.length ? usedLibs.map((l) => `- ${l.name}: ${l.license}`) : ["- no outside library"]), ...(files.some((f) => f.path === "js/kit.js") ? ["- Motion kit (js/kit.js, css/kit.css): written for this CMS, no outside code"] : []));
  // the final content and function check, before the draft is saved
  if (x.verify?.length) L.push("", "FINAL CHECK (content and function)", ...x.verify.map((v) => `- [${v.status === "ok" ? "pass" : v.status}] ${v.label}${v.status === "ok" ? "" : `: ${v.detail}`}`));
  if (x.gaps) L.push("", "DIFFERENCES FROM THE REFERENCE (measured in a real browser, after the fix step)", ...(x.gaps.length ? x.gaps.map((g) => `- [${g.severity}] ${g.what}. Reference: ${g.ref}. This site: ${g.mine}.`) : ["- no measurable difference"]));
  // tests: only what really ran is reported as run
  const beh = x.behaviour;
  const r = x.render;
  L.push("", "TESTS RUN", "- file, link, picture, phone-rule, motion, content, brand, contact and AI-look checks (from the files)");
  if (beh?.ran.length) L.push(...beh.ran.map((t) => `- in a real browser, on the built pages: ${t}`), ...beh.checks.filter((c) => c.status !== "ok").map((c) => `- built page problem: ${c.label}. ${c.detail}`));
  if (r?.available) L.push(...(r.ran ?? []).map((t) => `- in a real browser: ${t}`), ...r.checks.filter((c) => c.status !== "ok").map((c) => `- browser found a problem: ${c.label}. ${c.detail}`));
  L.push("", "TESTS NOT RUN", ...(r?.available ? (r.notRun ?? []) : ["no browser was available on this server, so nothing was tested in a real browser (layout at phone sizes, mobile menu, keyboard, console errors)", ...(r?.notRun ?? ["form submission", "comparison of screenshots with the reference", "performance score (Lighthouse)"])]).map((t) => `- ${t}`));
  if (x.backend) L.push("", "BACKEND AND OUTSIDE SERVICES", `- Output type: ${x.backend.outputType}.`, ...(x.backend.required || x.backend.integrations.length ? [`- Needs a backend or service, NOT configured: ${x.backend.integrations.join(", ") || "see the plan"}. The interface is built; no backend operation is simulated.`] : ["- Nothing here needs a backend."]));
  L.push("", "NOT DONE", "- pictures are not resized or converted to WebP here");
  if (other.length) L.push("", "NOTES FROM THE BUILD", ...other.map((n) => `- ${n}`));
  L.push("", "EDIT AND PUBLISH", "- Click any text or picture in the editor to change it; use Pages to add, rename or remove pages.", "- Run Full check after editing, then Publish to send the site to GitHub.");
  return L.join("\n");
}
