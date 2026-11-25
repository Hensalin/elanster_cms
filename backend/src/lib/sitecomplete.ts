import type { z } from "zod";
import { askAI } from "./ai";
import type { briefSchema } from "./aibrief";
import { checkFiles, parseFiles } from "./aisite";
import { MASTER_SYSTEM } from "./masterprompt";
import { facts } from "./clonerewrite";
import { addToMenu, homePath, listPages, menuOf, relHref, relabelMenu, resolveLink } from "./pagemanager";

/* The check after the AI has built a site: did it really make the pages the client asked for? One AI answer often stops after a few pages (it runs out of room), or
   renames a page, or links to pages it never wrote. This finds the pages that are missing, asks the AI for just those (using the site's own header, footer and styles),
   puts them in the menu with the client's names, and sends links that lead nowhere to the page they were meant for. A site that already has everything is left alone. */

type Brief = z.infer<typeof briefSchema>;
type SiteFile = { path: string; content: string };

/** What each kind of page is called in practice, so "Services" is found when the AI wrote "Ministries". */
export const PAGE_WORDS: Record<string, RegExp> = {
  about: /about|our story|who we are|our history|beliefs/i, services: /service|ministr|what we do|programs?|offer|worship/i, contact: /contact|visit|find us|get in touch|directions/i,
  gallery: /gallery|photos?|pictures|images/i, events: /events?|calendar|what.?s on|schedule/i, blog: /blog|news|articles|stories|updates/i, sermons: /sermons?|messages|teaching|media/i,
  team: /team|leaders|leadership|staff|pastors?|people/i, faq: /faq|questions/i, pricing: /pricing|plans|prices/i, testimonials: /testimonials?|reviews|stories/i, giving: /giv|donat/i,
};
const key = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, " ").trim();
const matcher = (name: string) => PAGE_WORDS[Object.keys(PAGE_WORDS).find((k) => key(name).includes(k)) ?? ""] ?? new RegExp(key(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") || "$^", "i");

/** The wanted pages (other than Home) that the site does not have. */
export function missingPages(files: { path: string; content: string; b64?: boolean }[], wanted: string[]): string[] {
  const pages = listPages(files as never, {});
  return [...new Set(wanted.map((w) => w.trim()).filter(Boolean))].filter((w) => key(w) !== "home" && !pages.some((p) => !p.home && matcher(w).test(`${p.slug} ${p.title} ${p.h1} ${p.navLabel}`)));
}

const SYSTEM_ADD = `You complete a finished website by writing ONLY the pages that are missing. Output ONLY files, each exactly:
=== FILE: path/name.ext ===
content
=== END FILE ===
Rules:
- One file per missing page, named from the page (about.html, contact.html). Each is a complete HTML page that uses EXACTLY the same <head> links (stylesheet and script files), the same header with its menu, and the same footer as index.html, and the site's existing CSS classes and motion attributes, so it looks like the same website.
- The content comes only from the client's brief. Never invent facts, names, times, numbers, quotes or addresses; leave out what the brief does not give. Each page has one h1, 2 to 4 sections and one clear action.
- If a page needs styles the site does not have, put the new rules in css/pages.css (one file for all pages) and link it from the new pages. Change nothing else; do not return existing files.`;

const trim = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "\n/* … */" : s);

/** Adds the missing pages, fixes the menu names and the dead links. Never throws: what could not be done is reported in `notes`. */
export async function completeSite(files: SiteFile[], brief: Brief, o: { existing?: string } = {}): Promise<{ files: SiteFile[]; notes: string[]; added: string[] }> {
  const notes: string[] = []; const added: string[] = []; let cur = files;
  const wanted = brief.pages ?? [];
  const missing = missingPages(cur, wanted);
  if (missing.length) {
    try {
      const index = cur.find((f) => f.path === homePath(cur as never))?.content ?? ""; const css = cur.filter((f) => /\.css$/i.test(f.path)).map((f) => `/* ${f.path} */\n${f.content}`).join("\n");
      const user = `CLIENT BRIEF\n${facts(brief, o.existing ?? "")}\n\nMISSING PAGES TO WRITE (file names are your choice, in this order): ${missing.join(", ")}\n\nTHE EXISTING index.html (copy its head, header and footer exactly):\n${trim(index, 24_000)}\n\nTHE EXISTING STYLES (reuse these classes):\n${trim(css, 24_000)}\n\nWrite the missing pages now.`;
      const r = await askAI({ system: MASTER_SYSTEM + "\n\n" + SYSTEM_ADD, messages: [{ role: "user", content: user }], maxTokens: 28000, timeoutMs: 250_000 });
      const got = parseFiles(r.text).filter((f) => !cur.some((c) => c.path === f.path) || f.path === "css/pages.css");
      const merged = checkFiles([...cur.filter((c) => !got.some((g) => g.path === c.path)), ...got]);
      if (!merged.ok) notes.push(`Some pages the AI wrote could not be used: ${merged.error}`);
      else {
        cur = merged.files; const pagesCss = got.some((g) => g.path === "css/pages.css");
        for (const g of got.filter((x) => /\.html?$/i.test(x.path))) {
          added.push(g.path);
          if (pagesCss) cur = cur.map((f) => (f.path === g.path && !f.content.includes("css/pages.css") ? { ...f, content: f.content.replace(/<\/head>/i, '  <link rel="stylesheet" href="css/pages.css">\n</head>') } : f));
        }
      }
    } catch (e) { notes.push(`The missing pages (${missing.join(", ")}) could not be written: ${(e as Error).message}. Add them in the Pages tab.`); }
  }

  // every wanted page is in the menu under the client's own name
  const pages = listPages(cur as never, {});
  for (const w of wanted) {
    if (key(w) === "home") continue;
    const p = pages.find((x) => !x.home && matcher(w).test(`${x.slug} ${x.title} ${x.h1} ${x.navLabel}`)); if (!p) continue;
    const label = w.trim().slice(0, 40);
    const inMenu = menuOf(cur as never).some((m) => m.path === p.path);
    cur = (inMenu ? relabelMenu(cur as never, p.path, label) : addToMenu(cur as never, p.path, label)) as SiteFile[];
  }

  // links that lead nowhere go to the page they were meant for (by their words), else home
  const have = new Set(cur.map((f) => f.path)); const home = homePath(cur as never); const live = listPages(cur as never, {}); let fixed = 0;
  cur = cur.map((f) => {
    if (!/\.html?$/i.test(f.path)) return f;
    const html = f.content.replace(/<a\b([^>]*?)\shref\s*=\s*(["'])([^"']*)\2([^>]*)>([\s\S]*?)<\/a>/gi, (m, a: string, q: string, v: string, b: string, inner: string) => {
      const t = resolveLink(f.path, v, have); if (!t || have.has(t) || !(/\.html?$/i.test(t) || !/\.[a-z0-9]{2,5}$/i.test(t.split("/").pop()!))) return m;
      const words = `${inner.replace(/<[^>]+>/g, " ")} ${t}`; const hit = live.find((p) => !p.home && Object.values(PAGE_WORDS).some((re) => re.test(words) && re.test(`${p.slug} ${p.title} ${p.navLabel}`)));
      fixed++; return `<a${a} href=${q}${relHref(f.path, hit?.path ?? home)}${q}${b}>${inner}</a>`;
    });
    return html === f.content ? f : { ...f, content: html };
  });
  if (fixed) notes.push(`${fixed} link(s) that led to missing pages now go to the right page.`);
  if (added.length) notes.push(`The AI left out ${added.length} page(s) you asked for; they were written afterwards: ${added.join(", ")}.`);
  return { files: cur, notes, added };
}
