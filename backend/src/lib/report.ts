import type { DraftFile } from "@/db/schema";
import { probeSite } from "./sitecheck";

/* The final delivery report, written from the files and the real checks (no AI): what was made, what works, what is missing, where pictures came from, what
   was not done, and how to edit and publish. It states only what the code can see. */

type Brief = Parameters<typeof probeSite>[1];

export function deliveryReport(files: DraftFile[], brief: Brief, notes: string[], pages: { file: string; name: string }[]): string {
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
  L.push("", "LIBRARIES", `- ${libs.length ? libs.join(", ") + " (local files; licences are MIT-style or similar)" : "none (plain HTML, CSS and JavaScript)"}`);
  L.push("", "NOT DONE", "- pictures are not resized or converted to WebP here", "- there is no comparison against the reference's screenshots yet", "- no Lighthouse or full accessibility audit has been run");
  if (other.length) L.push("", "NOTES FROM THE BUILD", ...other.map((n) => `- ${n}`));
  L.push("", "EDIT AND PUBLISH", "- Click any text or picture in the editor to change it; use Pages to add, rename or remove pages.", "- Run Full check after editing, then Publish to send the site to GitHub.");
  return L.join("\n");
}
