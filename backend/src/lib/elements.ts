/* Elements a person can insert into a draft page, next to the ready-made sections (sections.ts): a button, a picture, social links.
   Like the sections they are inline-styled with the site's own CSS variables (with plain fallbacks), so they fit any generated site.
   Unlike sections they take the person's own details (button text and link, social addresses), which are checked here:
   text is escaped and every link must be http(s), mailto, tel or a link inside the site. A picture adds a real file to the draft
   (images/image-N.svg), so clicking it in the preview replaces it like any other picture. */

export type Field = { key: string; label: string; type: "text" | "url" | "select"; placeholder?: string; options?: string[]; default?: string };
export type Rendered = { html: string; files: { path: string; content: string }[] } | { error: string };
export type ElementVariant = { id: string; name: string; description: string; render: (p: Record<string, string>, taken: Set<string>) => Rendered };
export type ElementType = { key: string; label: string; category: "Media" | "Social" | "Buttons" | "Utility"; hint?: string; fields: Field[]; variants: ElementVariant[] };

const V = (n: string, f: string) => `var(--${n}, ${f})`;
const text = V("text", "#101828"), border = V("border", "#e4e7ec"), surface = V("surface", "#f6f6f6"), primary = V("primary", "#2563eb"), bg = V("background", "#fff");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A link that cannot run code: http(s), mailto, tel, an anchor, or a path inside the site. Anything else becomes "#". */
export function safeUrl(raw: string | undefined): string {
  const u = (raw ?? "").trim(); if (!u) return "#";
  if (/^https?:\/\/[^\s"'<>]+$/i.test(u) || /^mailto:[^\s"'<>]+$/i.test(u) || /^tel:[+\d\s().-]+$/i.test(u) || /^#[\w-]*$/.test(u) || /^[\w./-]+\.html?(#[\w-]*)?$/i.test(u) || /^\/[\w./-]*$/.test(u)) return u;
  if (/^[\w.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(u)) return "https://" + u;   // "example.com/page" typed without https://
  return "#";
}
const ext = (u: string) => /^https?:/i.test(u) ? ` target="_blank" rel="noopener noreferrer"` : "";
const align = (p: Record<string, string>) => (["left", "center", "right"].includes(p.align) ? p.align : "center");
const wrap = (inner: string, p: Record<string, string>, pad = "28px 24px") => `<div style="padding:${pad};text-align:${align(p)};background:${bg}"><div style="max-width:1100px;margin:0 auto">${inner}</div></div>`;
const freePath = (taken: Set<string>, base: string, e: string) => { let n = 1, p = `${base}-${n}.${e}`; while (taken.has(p)) p = `${base}-${++n}.${e}`; taken.add(p); return p; };

/* ---------------- button ---------------- */
const base = "display:inline-flex;align-items:center;gap:10px;padding:13px 24px;font-weight:600;text-decoration:none;line-height:1.2";
const ARROW = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const button = (style: string, arrow = false) => (p: Record<string, string>): Rendered => {
  const label = (p.label ?? "").trim().slice(0, 60); if (!label) return { error: "Write the button text." };
  const url = safeUrl(p.url);
  return { html: wrap(`<a href="${esc(url)}"${ext(url)} style="${base};${style}">${esc(label)}${arrow ? ARROW : ""}</a>`, p), files: [] };
};
const BUTTON: ElementType = {
  key: "button", label: "Button", category: "Buttons",
  fields: [{ key: "label", label: "Button text", type: "text", placeholder: "Plan your visit", default: "Plan your visit" }, { key: "url", label: "Link", type: "url", placeholder: "https://… or #contact" }, { key: "align", label: "Position", type: "select", options: ["left", "center", "right"], default: "center" }],
  variants: [
    { id: "b1", name: "Solid", description: "Filled with the brand colour.", render: button(`background:${primary};color:#fff;border-radius:10px`) },
    { id: "b2", name: "Outline", description: "A line around the text, no fill.", render: button(`border:1.5px solid ${text};color:${text};border-radius:10px`) },
    { id: "b3", name: "Pill", description: "Fully rounded ends.", render: button(`background:${primary};color:#fff;border-radius:999px;padding:13px 28px`) },
    { id: "b4", name: "With an arrow", description: "Solid, with a small drawn arrow after the text.", render: button(`background:${text};color:${bg};border-radius:10px`, true) },
    { id: "b5", name: "Text link", description: "Just the words, underlined, no box.", render: button(`color:${text};padding:6px 0;border-bottom:2px solid ${primary};border-radius:0`, true) },
  ],
};

/* ---------------- picture ---------------- */
const placeholderSvg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#e9ecf0"/><g fill="none" stroke="#9aa3b2" stroke-width="${Math.max(3, Math.round(w / 220))}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${w / 2 - w * 0.09} ${h / 2 - w * 0.06}) scale(${w / 700})"><rect x="0" y="0" width="126" height="84" rx="10"/><circle cx="34" cy="26" r="9"/><path d="M0 70l34-26 26 20 22-14 44 30"/></g></svg>`;
const RATIOS: Record<string, [number, number]> = { wide: [1600, 900], standard: [1200, 900], square: [1000, 1000] };
const ratioOf = (p: Record<string, string>) => RATIOS[p.ratio] ?? RATIOS.wide;
const picture = (mode: "full" | "narrow" | "two") => (p: Record<string, string>, taken: Set<string>): Rendered => {
  const [w, h] = ratioOf(p); const alt = esc((p.alt ?? "").trim().slice(0, 140) || "Describe this picture");
  const n = mode === "two" ? 2 : 1; const files = Array.from({ length: n }, () => ({ path: freePath(taken, "images/image", "svg"), content: placeholderSvg(w, h) }));
  const img = (f: { path: string }, radius: string) => `<img src="${f.path}" width="${w}" height="${h}" alt="${alt}" loading="lazy" style="display:block;width:100%;height:auto;border-radius:${radius}">`;
  const html = mode === "full" ? wrap(img(files[0], "16px"), p, "24px")
    : mode === "narrow" ? wrap(`<div style="max-width:720px;margin:0 auto">${img(files[0], "16px")}</div>`, p, "24px")
    : wrap(`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">${files.map((f) => img(f, "14px")).join("")}</div>`, p, "24px");
  return { html, files };
};
const PICTURE: ElementType = {
  key: "image", label: "Picture", category: "Media",
  fields: [{ key: "alt", label: "What the picture shows", type: "text", placeholder: "Families arriving on a Sunday morning" }, { key: "ratio", label: "Shape", type: "select", options: ["wide", "standard", "square"], default: "wide" }],
  variants: [
    { id: "i1", name: "Full width", description: "Spans the page, rounded corners.", render: picture("full") },
    { id: "i2", name: "Narrow, centred", description: "A calmer, narrower picture in the middle.", render: picture("narrow") },
    { id: "i3", name: "Two side by side", description: "Two pictures in a row.", render: picture("two") },
  ],
};

/* ---------------- social links ---------------- */
const S = `fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
const svg = (inner: string) => `<svg width="22" height="22" viewBox="0 0 24 24" ${S} aria-hidden="true">${inner}</svg>`;
// Simple drawn marks in one stroke weight (not the networks' official logos).
const NETWORKS: { key: string; label: string; placeholder: string; icon: string }[] = [
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/yourpage", icon: svg(`<path d="M14 8h2.5V4.5H14A3.5 3.5 0 0 0 10.5 8v2H8v3.5h2.5V20H14v-6.5h2.5L17 10h-3V8.5c0-.3.2-.5.5-.5z"/>`) },
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourname", icon: svg(`<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".6" fill="currentColor"/>`) },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourchannel", icon: svg(`<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.5 9.6v4.8l4-2.4z" fill="currentColor"/>`) },
  { key: "x", label: "X", placeholder: "https://x.com/yourname", icon: svg(`<path d="M5 5l14 14M19 5L5 19"/>`) },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/company/yours", icon: svg(`<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 11v5M8.5 8.2v.1M12 16v-5M12 13c0-1.4 1-2.2 2.2-2.2s1.8.8 1.8 2.2v3"/>`) },
  { key: "whatsapp", label: "WhatsApp", placeholder: "https://wa.me/911234567890", icon: svg(`<path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18.2z"/><path d="M9.5 9.5c.3 2 2 3.8 4.2 4.6l1.3-1.3-1.8-1-.8.7c-.8-.4-1.5-1.1-1.8-1.9l.7-.8-1-1.8z"/>`) },
  { key: "email", label: "Email", placeholder: "hello@yourchurch.org", icon: svg(`<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M4.5 8l7.5 5.5L19.5 8"/>`) },
];
const social = (mode: "round" | "plain" | "pills") => (p: Record<string, string>): Rendered => {
  const items = NETWORKS.map((n) => { const raw = (p[n.key] ?? "").trim(); if (!raw) return null; const url = n.key === "email" && !/^mailto:/i.test(raw) ? safeUrl(`mailto:${raw}`) : safeUrl(raw); return url === "#" ? null : { n, url }; }).filter(Boolean) as { n: (typeof NETWORKS)[number]; url: string }[];
  if (!items.length) return { error: "Add at least one valid link, for example your Facebook or YouTube address." };
  const a = (n: (typeof NETWORKS)[number], url: string, style: string, label: boolean) => `<a href="${esc(url)}"${ext(url)} aria-label="${n.label}" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:${text};${style}">${n.icon}${label ? `<span style="font-weight:600;font-size:15px">${n.label}</span>` : ""}</a>`;
  const row = (inner: string) => `<div style="display:flex;gap:${mode === "plain" ? 22 : 12}px;flex-wrap:wrap;justify-content:${align(p) === "left" ? "flex-start" : align(p) === "right" ? "flex-end" : "center"}">${inner}</div>`;
  const style = mode === "round" ? `width:46px;height:46px;justify-content:center;border:1px solid ${border};border-radius:50%;background:${surface}` : mode === "pills" ? `padding:10px 16px;border:1px solid ${border};border-radius:999px` : "";
  return { html: wrap(row(items.map((i) => a(i.n, i.url, style, mode === "pills")).join("")), p), files: [] };
};
const SOCIAL: ElementType = {
  key: "social", label: "Social links", category: "Social",
  fields: [...NETWORKS.map((n): Field => ({ key: n.key, label: n.label, type: "url", placeholder: n.placeholder })), { key: "align", label: "Position", type: "select", options: ["left", "center", "right"], default: "center" }],
  variants: [
    { id: "l1", name: "Round icon buttons", description: "A row of circles, one icon each.", render: social("round") },
    { id: "l2", name: "Plain icons", description: "Just the icons, no frames.", render: social("plain") },
    { id: "l3", name: "Labelled pills", description: "Icon and name inside a rounded outline.", render: social("pills") },
  ],
};

/* ---------------- media embeds ----------------
   Only addresses from the named services are accepted, and each is rebuilt into that service's own embed address, so a person
   can never put another site (or a script) in a frame. */
const host = (u: URL, ...names: string[]) => names.some((n) => u.hostname === n || u.hostname.endsWith("." + n));
const parse = (raw: string): URL | null => { try { const u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`); return u.protocol === "https:" || u.protocol === "http:" ? u : null; } catch { return null; } };
const EMBED: Record<string, { name: string; example: string; to: (u: URL) => string | null; h: number }> = {
  youtube: { name: "YouTube", example: "https://www.youtube.com/watch?v=…", h: 56.25, to: (u) => {
    let id = "";
    if (host(u, "youtu.be")) id = u.pathname.slice(1).split("/")[0];
    else if (host(u, "youtube.com", "youtube-nocookie.com")) id = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1] ?? "";
    return /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null; } },
  vimeo: { name: "Vimeo", example: "https://vimeo.com/123456789", h: 56.25, to: (u) => {
    if (!host(u, "vimeo.com")) return null; const id = u.pathname.match(/\/(?:video\/)?(\d{5,12})(?:\/|$)/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null; } },
  spotify: { name: "Spotify", example: "https://open.spotify.com/playlist/…", h: 0, to: (u) => {
    if (!host(u, "spotify.com")) return null; const m = u.pathname.match(/\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{10,30})/);
    return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null; } },
  soundcloud: { name: "SoundCloud", example: "https://soundcloud.com/artist/track", h: 0, to: (u) => {
    if (!host(u, "soundcloud.com") || u.pathname.split("/").filter(Boolean).length < 2) return null;   // user/track
    return `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${u.pathname}`)}&color=%232563eb&auto_play=false`; } },
  applemusic: { name: "Apple Music", example: "https://music.apple.com/…", h: 0, to: (u) => (host(u, "music.apple.com") && u.pathname.length > 6 ? `https://embed.music.apple.com${u.pathname}${u.search}` : null) },
  podcasts: { name: "Apple Podcasts", example: "https://podcasts.apple.com/…", h: 0, to: (u) => (host(u, "podcasts.apple.com") && u.pathname.length > 6 ? `https://embed.podcasts.apple.com${u.pathname}${u.search}` : null) },
};
const AUDIO_H: Record<string, number> = { spotify: 352, soundcloud: 166, applemusic: 450, podcasts: 450 };
const embed = (kind: string, narrow: boolean) => (p: Record<string, string>): Rendered => {
  const e = EMBED[kind]; const u = parse(p.url ?? ""); const src = u ? e.to(u) : null;
  if (!src) return { error: `Paste a ${e.name} address, for example ${e.example}` };
  const title = `${e.name} player`; const width = narrow ? "max-width:720px;margin:0 auto" : "";
  const frame = e.h
    ? `<div style="${width}"><div style="position:relative;padding-top:${e.h}%;border-radius:16px;overflow:hidden;background:${surface}"><iframe src="${esc(src)}" title="${title}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div></div>`
    : `<div style="${width || "max-width:720px;margin:0 auto"}"><iframe src="${esc(src)}" title="${title}" loading="lazy" allow="autoplay; encrypted-media; fullscreen" referrerpolicy="strict-origin-when-cross-origin" style="display:block;width:100%;height:${AUDIO_H[kind]}px;border:0;border-radius:14px"></iframe></div>`;
  return { html: wrap(frame, p, "24px"), files: [] };
};
const embedType = (kind: string, hint: string): ElementType => ({
  key: kind, label: EMBED[kind].name, category: "Media", hint,
  fields: [{ key: "url", label: `${EMBED[kind].name} address`, type: "url", placeholder: EMBED[kind].example }],
  variants: EMBED[kind].h
    ? [{ id: "m1", name: "Full width", description: "Spans the page, rounded corners.", render: embed(kind, false) }, { id: "m2", name: "Narrow, centred", description: "A calmer, narrower player.", render: embed(kind, true) }]
    : [{ id: "m1", name: "Player", description: `The ${EMBED[kind].name} player, centred.`, render: embed(kind, true) }],
});

/* ---------------- utility ---------------- */
const DIVIDER: ElementType = {
  key: "divider", label: "Divider", category: "Utility", fields: [],
  variants: [
    { id: "d1", name: "Thin line", description: "A light line across the page.", render: () => ({ html: `<div style="padding:8px 24px;background:${bg}"><hr style="max-width:1100px;margin:0 auto;border:0;border-top:1px solid ${border}"></div>`, files: [] }) },
    { id: "d2", name: "Short rule", description: "A short, bold line.", render: () => ({ html: `<div style="padding:16px 24px;background:${bg}"><hr style="width:64px;margin:0 auto;border:0;border-top:4px solid ${primary};border-radius:4px"></div>`, files: [] }) },
    { id: "d3", name: "Dotted line", description: "A dotted line across the page.", render: () => ({ html: `<div style="padding:8px 24px;background:${bg}"><hr style="max-width:1100px;margin:0 auto;border:0;border-top:2px dotted ${border}"></div>`, files: [] }) },
  ],
};
const SPACER: ElementType = {
  key: "spacer", label: "Spacer", category: "Utility", fields: [],
  variants: [["s1", "Small", 32], ["s2", "Medium", 72], ["s3", "Large", 128]].map(([id, name, h]) => ({ id: id as string, name: name as string, description: `${h}px of empty space.`, render: (): Rendered => ({ html: `<div aria-hidden="true" style="height:${h}px;background:${bg}"></div>`, files: [] }) })),
};

/** The embed address for a pasted link from any of the supported services (to change a video or player that is already on the page), or null. */
export function embedSrc(raw: string): string | null {
  const u = parse(raw); if (!u) return null;
  for (const e of Object.values(EMBED)) { const s = e.to(u); if (s) return s; }
  return null;
}

export const ELEMENT_LIBRARY: ElementType[] = [
  BUTTON, PICTURE,
  embedType("youtube", "Paste the video's address from the browser."), embedType("vimeo", "Paste the video's address."),
  embedType("spotify", "Paste a track, album, playlist or podcast link."), embedType("soundcloud", "Paste a track link."),
  embedType("applemusic", "Paste an album or playlist link."), embedType("podcasts", "Paste a show or episode link."),
  SOCIAL, DIVIDER, SPACER,
];

/** Checks the person's details and returns the HTML (and any new files) for one element, or a plain-words error. */
export function renderElement(type: string, variant: string, params: Record<string, string>, taken: Set<string>): Rendered {
  const t = ELEMENT_LIBRARY.find((x) => x.key === type); const v = t?.variants.find((x) => x.id === variant);
  if (!t || !v) return { error: "That element was not found." };
  const p: Record<string, string> = {}; for (const f of t.fields) p[f.key] = String(params[f.key] ?? f.default ?? "").slice(0, 300);
  return v.render(p, taken);
}
export const elementMeta = () => ELEMENT_LIBRARY.map((t) => ({ key: t.key, label: t.label, category: t.category, hint: t.hint ?? "", fields: t.fields, variants: t.variants.map((v) => ({ id: v.id, name: v.name, description: v.description })) }));
