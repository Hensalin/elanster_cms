import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import { safeFetch, sniffImage } from "./netguard";
import { readLive } from "./liveread";

/* Reads a client's CURRENT live website so its content can be put into the new design: the words of its pages, its contact details, its logo, its main colour and its
   photographs. Only public pages of the address the client typed are read (through the SSRF-safe fetch: private and local addresses are refused), at most 8 pages, and
   nothing is copied except what is returned here: words, a phone, an email, an address, a colour and pictures, which the client then sees and can change in the form.
   The old site's code, styles and layout are never used. */

const UA = "ElansterCMS-Import/1.0 (reads a client's own website to fill their new one)";
const MAX_PAGES = 8;
const isEl = (n: AnyNode): n is Element => n.type === "tag";
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const get = async (url: string, max: number) => { try { const r = await safeFetch(url, { maxBytes: max, timeoutMs: 12_000, headers: { "user-agent": UA, accept: "text/html,*/*" } }); return r.ok ? r : null; } catch { return null; } };
const textOf = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && !/^(script|style|svg|noscript|template)$/.test(n.name) ? n.children.map(textOf).join(" ") : "");
const all = (ns: AnyNode[], names: string[], out: Element[] = []): Element[] => { for (const n of ns) { if (!isEl(n)) continue; if (names.includes(n.name)) out.push(n); all(n.children, names, out); } return out; };
const dec = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export type ImportedAsset = { name: string; type: "image/png" | "image/jpeg" | "image/webp"; b64: string };
export type ImportedSite = { host: string; pages: { title: string; url: string }[]; existing: string; color?: string; phone?: string; email?: string; address?: string; logo?: ImportedAsset; images: ImportedAsset[]; notes: string[] };

const sat = (h: string) => { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
const lum = (h: string) => (parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11) / 255;
const FRAMEWORK = new Set(["#0d6efd", "#6610f2", "#6f42c1", "#d63384", "#dc3545", "#fd7e14", "#ffc107", "#198754", "#20c997", "#0dcaf0", "#007bff", "#28a745", "#17a2b8", "#007aff"]);
const hexOf = (c: string) => { const m = c.trim().toLowerCase().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/); if (!m) return null; const h = m[1]; return "#" + (h.length === 3 ? h.split("").map((x) => x + x).join("") : h); };

async function picture(url: string, name: string): Promise<ImportedAsset | null> {
  try {
    const r = await safeFetch(url, { maxBytes: 3_000_000, timeoutMs: 12_000, headers: { "user-agent": UA, accept: "image/*" } }); if (!r.ok) return null;
    const type = sniffImage(r.buf); if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") return null;
    return { name, type, b64: r.buf.toString("base64") };
  } catch { return null; }
}

export async function importSite(raw: string): Promise<ImportedSite> {
  let start: URL; try { start = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`); } catch { throw new Error("That is not a web address. Write it like https://www.yourchurch.org"); }
  if (!/^https?:$/.test(start.protocol)) throw new Error("Use an http or https address.");
  const home = await get(start.toString(), 2_000_000); if (!home) throw new Error("That website could not be opened right now. Check the address and that the site is online.");
  const notes: string[] = []; const base = home.url; const homeHtml = home.text(); const homeDoc = parseDocument(homeHtml);

  // pages: the home page and the pages its own menu links to
  const links = new Map<string, string>();
  for (const a of all(homeDoc.children, ["a"])) {
    const h = a.attribs.href; if (!h || /^(#|mailto:|tel:|javascript:)/i.test(h)) continue;
    try { const u = new URL(h, base); u.hash = ""; if (u.origin !== base.origin || /\.(pdf|jpe?g|png|gif|webp|svg|zip|mp3|mp4|docx?|xlsx?)$/i.test(u.pathname) || u.toString() === base.toString()) continue; if (!links.has(u.toString())) links.set(u.toString(), flat(textOf(a)).slice(0, 40)); } catch { /* skip */ }
  }
  const pages: { title: string; url: string; html: string }[] = [{ title: flat(textOf(all(homeDoc.children, ["title"])[0] ?? homeDoc)).slice(0, 80) || "Home", url: base.toString(), html: homeHtml }];
  for (const [u, label] of [...links].slice(0, MAX_PAGES - 1)) { const r = await get(u, 1_500_000); if (r) pages.push({ title: label || new URL(u).pathname, url: r.url.toString(), html: r.text() }); }

  // words
  const parts: string[] = []; let budget = 7400;
  for (const p of pages) {
    const doc = parseDocument(p.html); const body = all(doc.children, ["main"])[0] ?? all(doc.children, ["body"])[0] ?? doc;
    const seen = new Set<string>(); const lines: string[] = [];
    for (const el of all([body], ["h1", "h2", "h3", "p", "li", "address", "blockquote"])) {
      if (all([el], ["h1", "h2", "h3", "p", "li", "blockquote"]).length > 1 && el.name === "li") continue;
      const t = dec(flat(textOf(el))); if (t.length < (/^h/.test(el.name) ? 3 : 25) || t.length > 600 || seen.has(t.toLowerCase())) continue; seen.add(t.toLowerCase()); lines.push(/^h/.test(el.name) ? `## ${t}` : t);
    }
    const block = `# ${p.title}\n${lines.join("\n")}\n`; if (budget <= 0) break; parts.push(block.slice(0, budget)); budget -= block.length;
  }
  let existing = parts.join("\n").slice(0, 7800);
  // a site that builds its words with scripts sends an almost empty page: read it again in a real browser, the way a visitor sees it
  if (existing.length < 200) {
    const live = await readLive(base.toString()).catch(() => null);
    if (live && live.text.length > existing.length + 100) { existing = `# ${live.title || "Home"}\n${live.text}`.slice(0, 7800); notes.push("This site builds its pages with scripts, so it was read in a real browser (the home page, with its closed answers opened)."); }
  }
  if (existing.length < 80) notes.push("Very little text could be read from this site. It may build its pages with scripts. Paste the text you want into the box instead.");

  // contact details
  const htmlAll = pages.map((p) => p.html).join("\n");
  const phone = /href=["']tel:([+\d][\d\s().-]{6,20})["']/i.exec(htmlAll)?.[1]?.trim();
  const email = /href=["']mailto:([^"'?\s]+@[^"'?\s]+)["']/i.exec(htmlAll)?.[1]?.trim();
  let address: string | undefined;
  for (const m of htmlAll.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { const j = JSON.parse(m[1]); const a = (Array.isArray(j) ? j : [j, ...(j["@graph"] ?? [])]).map((x: { address?: { streetAddress?: string; addressLocality?: string; postalCode?: string } }) => x?.address).find(Boolean); if (a) { address = [a.streetAddress, a.addressLocality, a.postalCode].filter(Boolean).join(", "); break; } } catch { /* not valid JSON */ } }
  if (!address) { const el = all(homeDoc.children, ["address"])[0]; if (el) address = dec(flat(textOf(el))).slice(0, 160) || undefined; }

  // colour: the site's own theme colour, else its most used strong colour
  let color = hexOf(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i.exec(homeHtml)?.[1] ?? "") ?? undefined;
  if (!color) {
    const css: string[] = [...homeHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
    for (const a of all(homeDoc.children, ["link"]).filter((l) => /stylesheet/i.test(l.attribs.rel ?? "")).slice(0, 3)) { try { const u = new URL(a.attribs.href ?? "", base); if (u.origin === base.origin) { const r = await get(u.toString(), 600_000); if (r) css.push(r.text()); } } catch { /* skip */ } }
    const count = new Map<string, number>(); for (const m of css.join("\n").matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)) { const h = hexOf(m[0]); if (h && !FRAMEWORK.has(h) && sat(h) > 0.4 && lum(h) > 0.12 && lum(h) < 0.9) count.set(h, (count.get(h) ?? 0) + 1); }
    color = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  }

  // logo and photographs
  const abs = (src?: string) => { try { return src ? new URL(src, base).toString() : null; } catch { return null; } };
  const imgs = all(homeDoc.children, ["img"]);
  const logoEl = imgs.find((i) => /logo|brand/i.test(`${i.attribs.src ?? ""} ${i.attribs.alt ?? ""} ${i.attribs.class ?? ""} ${(i.parent as Element | null)?.attribs?.class ?? ""}`));
  const logoUrl = abs(logoEl?.attribs.src) ?? abs(/<link[^>]+rel=["']apple-touch-icon["'][^>]+href=["']([^"']+)["']/i.exec(homeHtml)?.[1]) ?? abs(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(homeHtml)?.[1]);
  const logo = logoUrl ? (await picture(logoUrl, "logo")) ?? undefined : undefined;
  if (!logo) notes.push("No logo picture could be found on the site. Upload your logo, or your name will be set in type.");
  const photos: ImportedAsset[] = []; const seenUrl = new Set<string>(logoUrl ? [logoUrl] : []);
  const candidates = pages.flatMap((p) => all(parseDocument(p.html).children, ["img"]).map((i) => ({ i, page: p.url })));
  for (const { i, page } of candidates) {
    if (photos.length >= 6) break;
    const src = i.attribs["data-src"] || i.attribs.src; let u: string | null = null; try { u = src ? new URL(src, page).toString() : null; } catch { /* skip */ }
    if (!u || seenUrl.has(u) || /(logo|icon|sprite|avatar|favicon|pixel|spacer|badge|button|arrow|flag)/i.test(u) || /\.(svg|gif|ico)(\?|$)/i.test(u)) continue;
    const w = Number(i.attribs.width); if (w && w < 300) continue; seenUrl.add(u);
    const p = await picture(u, `photo-${photos.length + 1}`); if (p && p.b64.length > 20_000) photos.push(p);
  }
  if (!photos.length) notes.push("No photographs could be taken from the site. Upload your own photos, or free online photos will be used.");
  return { host: base.host, pages: pages.map((p) => ({ title: p.title, url: p.url })), existing, color, phone, email, address, logo, images: photos, notes };
}
