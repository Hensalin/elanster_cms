import type { DraftFile } from "@/db/schema";
import { UA, fetchPublic } from "./refclone";
import { sniffImage } from "./netguard";
import { htmlPages, resolveLink } from "./pagemanager";

/* Repairs a copied site that lost files (for example stylesheets and scripts beyond an older copy limit): every file the pages and styles need but the draft lacks is fetched
   again from the same place on the reference's demo and added at the same path. Pages, texts, pictures and everything already in the draft stay exactly as they are. */

const TEXT = /\.(css|js|json|svg|txt|webmanifest)$/i; const BIN = /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf)$/i;

/** Files the pages and stylesheets refer to by a relative path but the draft does not have. */
export function missingFiles(files: DraftFile[]): string[] {
  const have = new Set(files.map((f) => f.path)); const out = new Set<string>();
  for (const f of htmlPages(files)) {
    for (const m of f.content.matchAll(/<link\b[^>]*>/gi)) { const h = /\bhref=["']([^"']+)["']/i.exec(m[0])?.[1]; if (h && /stylesheet|icon/i.test(m[0])) { const t = resolveLink(f.path, h, have); if (t && !have.has(t) && (TEXT.test(t) || BIN.test(t))) out.add(t); } }
    for (const m of f.content.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) { const t = resolveLink(f.path, m[1], have); if (t && !have.has(t) && TEXT.test(t)) out.add(t); }
  }
  for (const f of htmlPages(files)) {
    const refs: string[] = [];
    for (const m of f.content.matchAll(/\s(?:src|poster|data-src|data-bg|data-background)\s*=\s*["']([^"']+)["']/gi)) refs.push(m[1]);
    for (const m of f.content.matchAll(/\s(?:srcset|data-srcset)\s*=\s*["']([^"']+)["']/gi)) for (const part of m[1].split(",")) refs.push(part.trim().split(/\s+/)[0] ?? "");
    for (const m of f.content.matchAll(/url\(\s*(['"]?)(?!data:|https?:|\/\/|#)([^'")]+)\1\s*\)/gi)) refs.push(m[2]);
    for (const h of refs) { const t = resolveLink(f.path, h, have); const p = t?.split(/[?#]/)[0]; if (p && !have.has(p) && BIN.test(p)) out.add(p); }
  }
  for (const f of files) if (!f.b64 && /\.css$/i.test(f.path)) for (const m of f.content.matchAll(/url\(\s*(['"]?)(?!data:|https?:|\/\/|#)([^'")]+)\1\s*\)/gi)) {
    const t = resolveLink(f.path, m[2], have); const p = t?.split(/[?#]/)[0];
    if (p && !have.has(p) && BIN.test(p)) out.add(p);
  }
  return [...out];
}

export async function repairFiles(files: DraftFile[], base: string): Promise<{ files: DraftFile[]; added: string[]; left: string[] }> {
  let cur = files; const added: string[] = []; let bytes = 0;
  for (let round = 0; round < 3; round++) {
    const need = missingFiles(cur).slice(0, 60); if (!need.length) break;
    let got = 0;
    for (let i = 0; i < need.length; i += 8) {
      if (bytes > 30_000_000) break;
      const results = await Promise.all(need.slice(i, i + 8).map(async (path) => {
        try { const r = await fetchPublic(new URL(path, base).toString(), { maxBytes: 3_000_000, timeoutMs: 12_000, headers: { "user-agent": UA, accept: "*/*" } }); return { path, r }; } catch { return { path, r: null }; }
      }));
      for (const { path, r } of results) {
        if (!r || !r.ok || /^text\/html/i.test(r.headers.get("content-type") ?? "")) continue;   // a "not found" page is not the file
        bytes += r.buf.length;
        if (BIN.test(path) && !/\.svg$/i.test(path)) { if (/\.(png|jpe?g|gif|webp|avif|ico)$/i.test(path) && !sniffImage(r.buf)) continue; cur = [...cur, { path, content: r.buf.toString("base64"), b64: true }]; }
        else cur = [...cur, { path, content: r.text() }];
        added.push(path); got++;
      }
    }
    if (!got) break;
  }
  return { files: cur, added, left: missingFiles(cur) };
}
