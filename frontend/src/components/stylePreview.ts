import { srcDoc, type DFile } from "@/components/DraftPreview";

export type StyleResult = { section: { index: number; label: string; kind: string; start: number; end: number; hash: string } };

const mark = (html: string) => html.replace(/^(\s*<[a-zA-Z][\w-]*)/, "$1 data-sv-target");

/** The whole page with one section swapped for a style, scrolled so that section is at the top (only used for the side-by-side preview). */
export function previewDoc(files: DFile[], page: string, r: StyleResult, html: string, css: string) {
  const f = files.find((x) => x.path === page); if (!f) return "";
  const c = f.content.slice(0, r.section.start) + mark(html) + f.content.slice(r.section.end);
  const withCss = css ? (c.includes("</head>") ? c.replace("</head>", `<style>${css}</style></head>`) : `<style>${css}</style>` + c) : c;
  const doc = srcDoc(files.map((x) => (x === f ? { ...x, content: withCss } : x)), page);
  const tail = `<style>[data-reveal],.reveal{opacity:1!important;transform:none!important}html{scroll-behavior:auto!important}</style><script>addEventListener("load",function(){var t=document.querySelector("[data-sv-target]");if(t)t.scrollIntoView({block:"start"})})</script>`;
  return doc.includes("</body>") ? doc.replace("</body>", tail + "</body>") : doc + tail;
}
