import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";

/* Inserts a ready-made section's HTML into a draft page, just before </main> (or </body> if the page has no <main>).
   Uses the same parse-with-position-indices approach as htmledit.ts, so it finds the real closing tag instead of
   guessing with a regex that could match the wrong occurrence in an AI-generated file. */

const isEl = (n: AnyNode): n is Element => n.type === "tag";

/** Puts a section at an exact position in the page (an offset from listSections: the end of one section, or the start of one). */
export function insertAt(html: string, sectionHtml: string, at: number): string {
  return html.slice(0, at) + "\n" + sectionHtml + "\n" + html.slice(at);
}

export function insertSection(html: string, sectionHtml: string): { html: string; inserted: boolean } {
  const doc = parseDocument(html, { withStartIndices: true, withEndIndices: true });
  let target: Element | null = null;
  const walk = (n: AnyNode) => {
    if (target || !isEl(n)) return;
    if (n.name === "main") { target = n; return; }
    n.children.forEach(walk);
  };
  doc.children.forEach(walk);
  if (!target) { const walk2 = (n: AnyNode) => { if (target || !isEl(n)) return; if (n.name === "body") { target = n; return; } n.children.forEach(walk2); }; doc.children.forEach(walk2); }
  if (!target) return { html, inserted: false };
  const t = target as Element;
  const lastChild = t.children[t.children.length - 1] as (AnyNode & { endIndex: number | null }) | undefined;
  let at: number | null = null;
  if (lastChild?.endIndex != null) at = lastChild.endIndex + 1; // right after the last child
  else { // an empty element: insert right after its opening tag's own ">" instead of before it
    const open = (t as unknown as { startIndex: number | null }).startIndex;
    const gt = open != null ? html.indexOf(">", open) : -1;
    at = gt >= 0 ? gt + 1 : null;
  }
  if (at == null) return { html, inserted: false };
  return { html: html.slice(0, at) + "\n" + sectionHtml + "\n" + html.slice(at), inserted: true };
}
