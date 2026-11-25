import type { DraftFile } from "@/db/schema";
import { autoFields, slugOf } from "./sitescan";
import type { PageField } from "./pagecontent";
import { applyEdits } from "./htmledit";

/* Phase A of the AI editor roadmap (docs/ai-editor-roadmap.md): lets a draft's own text be click-edited before the
   site is ever published, by reusing the exact scan (sitescan.ts's autoFields, built on pagetexts.ts) and the exact
   splice engine (htmledit.ts's applyEdits) that the live, GitHub-synced page editor already uses — just run directly
   against the draft's own file content instead of a fetched URL. A draft has no separate "published" copy to protect,
   so an edit is written straight into the file; there is no draft/live distinction to keep in step. Images (replacing
   the picture itself) are a later phase; this only covers text. */

const HTML = /\.html?$/i;
const isHtml = (f: DraftFile) => HTML.test(f.path) && !f.b64;

export type DraftFields = { files: { path: string; slug: string; fields: PageField[] }[]; global: PageField[] };

/** The editable text on every page of a draft, grouped the same way a live website is: text repeated across most
    pages (the nav, the footer) becomes one shared field instead of one per page. */
export function draftFields(files: DraftFile[]): DraftFields {
  const pages = files.filter(isHtml).map((f) => ({ page: { slug: slugOf(f.path), title: f.path, file: f.path, fields: [] as PageField[] }, html: f.content }));
  const glob = new Map<string, PageField>();
  autoFields(pages, glob);
  return { files: pages.map((p) => ({ path: p.page.file!, slug: p.page.slug, fields: p.page.fields })), global: [...glob.values()] };
}

/** Every field key `draftFields` currently recognises, so an edit can be checked against real text instead of trusted blindly. */
export const knownKeys = (f: DraftFields) => new Set([...f.global, ...f.files.flatMap((x) => x.fields)].map((x) => x.key));

/** Writes a map of field key → new text into every HTML file of the draft (a "global" key lands wherever it recurs,
    a page's own key only matches that page, because the key is built from the page's own slug). Returns the new
    file list (only touched files are new objects) and how many pieces of text actually changed. */
export function applyDraftEdits(files: DraftFile[], values: Record<string, string>): { files: DraftFile[]; changed: number } {
  let changed = 0;
  const out = files.map((f) => {
    if (!isHtml(f)) return f;
    const { html, changed: n } = applyEdits(f.content, slugOf(f.path), values, (url) => url);
    if (!n) return f;
    changed += n; return { ...f, content: html };
  });
  return { files: out, changed };
}
