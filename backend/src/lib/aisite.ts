/* AI Create, step 2: sends PROMPT.md to whichever AI is connected (ai.ts) and turns the answer into website files.
   The files are checked before anyone can use them. */
import { askAI, hasAiKey } from "./ai";

export type SiteFile = { path: string; content: string };
export { hasAiKey };

export const SYSTEM = `You are an expert web designer and front-end engineer who builds beautiful, modern, conversion-focused websites in the quality of Framer, Webflow and Lovable.
Rules: follow the brief exactly; write original, specific copy; deliver complete files (never "..." or placeholders); use only static HTML/CSS/JS; no external resources.
Output ONLY files in this exact format and nothing else:
=== FILE: path/name.ext ===
content
=== END FILE ===`;

export const serialize = (files: SiteFile[]) => files.map((f) => `=== FILE: ${f.path} ===\n${f.content}\n=== END FILE ===`).join("\n\n");

export function parseFiles(text: string): SiteFile[] {
  const out: SiteFile[] = []; const re = /=== FILE:\s*([^\n=]+?)\s*===\r?\n([\s\S]*?)\r?\n=== END FILE ===/g;
  for (let m; (m = re.exec(text)); ) {
    let content = m[2]; const fence = content.match(/^```[a-z]*\r?\n([\s\S]*?)\r?\n```\s*$/i); if (fence) content = fence[1];   // a code fence around a file is removed
    out.push({ path: m[1].trim().replace(/^\.?\//, ""), content });
  }
  return out;
}

const PATH = /^[a-z0-9][a-z0-9/_.-]{0,80}\.(html|css|js|svg|json|txt|webmanifest)$/i;
export function checkFiles(files: SiteFile[]): { ok: true; files: SiteFile[] } | { ok: false; error: string } {
  if (!files.length) return { ok: false, error: "The AI did not return any files. Try again." };
  if (files.length > 40) return { ok: false, error: "Too many files" };
  const seen = new Set<string>(); let total = 0;
  for (const f of files) {
    if (!PATH.test(f.path) || f.path.includes("..") || f.path.includes("//")) return { ok: false, error: `Not an allowed file name: ${f.path}` };
    if (seen.has(f.path)) return { ok: false, error: `Duplicate file: ${f.path}` };
    seen.add(f.path); total += f.content.length;
    if (/\.html?$/i.test(f.path) && /<script[^>]+src\s*=\s*["']?(https?:)?\/\//i.test(f.content)) return { ok: false, error: `${f.path} loads an outside script, which is not allowed` };
    if (/<link[^>]+href\s*=\s*["']?(https?:)?\/\/(?!fonts\.(googleapis|gstatic)\.com)/i.test(f.content) && /rel\s*=\s*["']?stylesheet/i.test(f.content)) return { ok: false, error: `${f.path} loads an outside stylesheet, which is not allowed` };
    if (/\.js$/i.test(f.path) && /\b(eval\s*\(|new Function\s*\(|document\.write\s*\()/.test(f.content)) return { ok: false, error: `${f.path} uses unsafe code` };
  }
  if (total > 900_000) return { ok: false, error: "The website is too large" };
  if (!seen.has("index.html")) return { ok: false, error: "The website has no index.html" };
  return { ok: true, files };
}

/** Asks the connected AI to build (or change) the website. `previous` makes it a revision of an earlier result. */
export async function generateSite(promptMd: string, previous?: { files: SiteFile[]; feedback: string }, system: string = SYSTEM): Promise<SiteFile[]> {
  const messages: { role: "user" | "assistant"; content: string }[] = [{ role: "user", content: promptMd }];
  if (previous) messages.push({ role: "assistant", content: serialize(previous.files) }, { role: "user", content:
    `Change the website as follows, keeping everything else:\n\n${previous.feedback}\n\nReturn ALL files again in the same format.` });
  const { text, truncated } = await askAI({ system, messages, maxTokens: 32000, timeoutMs: 280_000 });
  const checked = checkFiles(parseFiles(text));
  if (!checked.ok) throw new Error(truncated ? "The website was too long for one go. Try fewer pages." : checked.error);
  return checked.files;
}
