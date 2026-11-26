import type { DraftFile } from "@/db/schema";
import { safeFetch } from "./netguard";

/* Design research for the build: the libraries a reference-quality site may need, chosen from the real design requirements and added only when the plan asks for them
   (never "just in case"). Each is open source with its licence listed (most are MIT; GSAP uses its own free licence, which is not MIT, so read gsap.com/standard-license before using it for a client), pinned to an exact version, and downloaded once into the draft's own files (js/vendor, css/vendor), so the finished site has no
   outside script and works offline. The AI picks from this list while planning; the CMS adds the files and the script and style tags. */

export type Lib = { id: string; name: string; license: string; use: string; js: string[]; css: string[]; global: string; usage: string };
const CDN = "https://cdn.jsdelivr.net/npm";
export const LIBS: Lib[] = [
  { id: "gsap", name: "GSAP 3.12.5", license: "GreenSock Standard License (free for websites)", use: "rich timeline animation: hero sequences, staggered entrances, text and line reveals", js: [`${CDN}/gsap@3.12.5/dist/gsap.min.js`], css: [], global: "gsap", usage: "window.gsap; gsap.from(el, {y: 40, opacity: 0, duration: .9, stagger: .08, ease: 'power3.out'})" },
  { id: "scrolltrigger", name: "GSAP ScrollTrigger 3.12.5", license: "GreenSock Standard License (free for websites)", use: "scroll-linked animation, pinned and parallax sections (needs gsap)", js: [`${CDN}/gsap@3.12.5/dist/ScrollTrigger.min.js`], css: [], global: "ScrollTrigger", usage: "gsap.registerPlugin(ScrollTrigger); gsap.from(el, {scrollTrigger: {trigger: el, start: 'top 85%'}, y: 40, opacity: 0})" },
  { id: "lenis", name: "Lenis 1.1.13", license: "MIT", use: "smooth scrolling that matches premium reference sites", js: [`${CDN}/lenis@1.1.13/dist/lenis.min.js`], css: [`${CDN}/lenis@1.1.13/dist/lenis.css`], global: "Lenis", usage: "const lenis = new Lenis(); requestAnimationFrame(function raf(t){ lenis.raf(t); requestAnimationFrame(raf) }); skip when prefers-reduced-motion" },
  { id: "swiper", name: "Swiper 11.1.14", license: "MIT", use: "carousels and sliders with touch, keyboard and accessibility support (testimonial rows, galleries, event strips)", js: [`${CDN}/swiper@11.1.14/swiper-bundle.min.js`], css: [`${CDN}/swiper@11.1.14/swiper-bundle.min.css`], global: "Swiper", usage: "new Swiper('.swiper', { slidesPerView: 1, breakpoints: { 768: { slidesPerView: 2 } }, a11y: true })" },
  { id: "aos", name: "AOS 2.3.4", license: "MIT", use: "simple scroll-reveal attributes when a lighter option than GSAP is enough", js: [`${CDN}/aos@2.3.4/dist/aos.js`], css: [`${CDN}/aos@2.3.4/dist/aos.css`], global: "AOS", usage: "AOS.init({ duration: 800, once: true }); data-aos='fade-up' on elements" },
  { id: "glightbox", name: "GLightbox 3.3.0", license: "MIT", use: "picture galleries and video pop-ups that open in a lightbox", js: [`${CDN}/glightbox@3.3.0/dist/js/glightbox.min.js`], css: [`${CDN}/glightbox@3.3.0/dist/css/glightbox.min.css`], global: "GLightbox", usage: "GLightbox({ selector: '.glightbox' }); <a class='glightbox' href='big.jpg'>" },
  { id: "chartjs", name: "Chart.js 4.4.4", license: "MIT", use: "real charts for a product dashboard (line, bar, doughnut) drawn from the demo-data file", js: [`${CDN}/chart.js@4.4.4/dist/chart.umd.js`], css: [], global: "Chart", usage: "new Chart(canvasEl, { type: 'line', data: { labels: [...], datasets: [{ data: [...], borderColor: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() }] }, options: { animation: { duration: 900 }, plugins: { legend: { display: false } } } }); give every canvas an aria-label and a text summary; numbers come from the client's own product or carry a 'Sample data' note" },
  { id: "splitting", name: "Splitting 1.0.6", license: "MIT", use: "split a heading into words or characters for staggered word and line reveals", js: [`${CDN}/splitting@1.0.6/dist/splitting.min.js`], css: [`${CDN}/splitting@1.0.6/dist/splitting.css`], global: "Splitting", usage: "Splitting(); then <h1 data-splitting> gets .word/.char spans with --word-index and --char-index; animate them with CSS transition-delay: calc(var(--word-index) * 60ms) when the heading gets its is-in class" },
];
const byId = new Map(LIBS.map((l) => [l.id, l]));

/** The list as the planner sees it. */
export const catalogText = () => LIBS.map((l) => `- ${l.id}: ${l.use}.`).join("\n");

/** Resolves the planner's picks (adds ScrollTrigger's need for GSAP, drops unknown names, caps the number). */
export function pickLibs(ids: unknown): Lib[] {
  const want = new Set((Array.isArray(ids) ? ids : []).map((x) => String(x).toLowerCase().trim()).filter((x) => byId.has(x)));
  if (want.has("scrolltrigger")) want.add("gsap");
  if (want.has("aos") && want.has("gsap")) want.delete("aos");   // one reveal system, not two
  return LIBS.filter((l) => want.has(l.id)).slice(0, 4);
}

/** Downloads the chosen libraries into the draft's own files. A library that cannot be fetched is skipped and reported; the site still works without it. */
export async function vendorLibs(libs: Lib[]): Promise<{ files: DraftFile[]; used: Lib[]; notes: string[] }> {
  const files: DraftFile[] = []; const used: Lib[] = []; const notes: string[] = [];
  for (const l of libs) {
    const got: DraftFile[] = [];
    try {
      for (const u of l.js) { const r = await safeFetch(u, { maxBytes: 900_000, timeoutMs: 15_000, httpsOnly: true }); if (!r.ok) throw new Error(String(r.status)); got.push({ path: `js/vendor/${u.split("/").pop()!}`, content: r.text() }); }
      for (const u of l.css) { const r = await safeFetch(u, { maxBytes: 400_000, timeoutMs: 15_000, httpsOnly: true }); if (!r.ok) throw new Error(String(r.status)); got.push({ path: `css/vendor/${u.split("/").pop()!}`, content: r.text() }); }
      files.push(...got); used.push(l);
    } catch (e) { notes.push(`${l.name} could not be downloaded (${(e as Error).message.slice(0, 40)}), so the site is built without it.`); }
  }
  return { files, used, notes };
}

/** Script and style tags for the vendored files, in the order they must load (libraries before the site's own script). */
export function vendorTags(files: DraftFile[]): { head: string; body: string } {
  const css = files.filter((f) => f.path.startsWith("css/vendor/")).map((f) => `<link rel="stylesheet" href="${f.path}">`).join("\n");
  const order = ["gsap.min.js", "ScrollTrigger.min.js"]; const js = files.filter((f) => f.path.startsWith("js/vendor/")).sort((a, b) => (order.indexOf(a.path.split("/").pop()!) + 1 || 99) - (order.indexOf(b.path.split("/").pop()!) + 1 || 99)).map((f) => `<script src="${f.path}"></script>`).join("\n");
  return { head: css, body: js };
}
