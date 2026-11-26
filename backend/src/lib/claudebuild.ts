import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDocument } from "htmlparser2";
import type { AnyNode, Element } from "domhandler";
import type { DraftFile } from "@/db/schema";
import type { AIImage } from "./ai";
import type { Ref } from "./framerrefs";
import type { Brief } from "./aibrief";
import { runAgent, type Tool, type ToolResult } from "./agent";
import { buildClaudePrompt } from "./claudeprompt";
import { refIntel } from "./refintel";
import { pickReferenceShots } from "./refscan";
import { openBrowser, withServedSite, type OpenBrowser } from "./rendercheck";
import { assertPublicUrl, safeFetch } from "./netguard";
import { checkFiles } from "./aisite";
import { probeSite } from "./sitecheck";
import { finalVerify } from "./finalverify";
import { behaviourChecks } from "./sitebehaviour";
import { buildKit, pickKit, pruneKit } from "./motionkit";
import { pickLibs, vendorLibs, vendorTags } from "./techcatalog";
import { findStockPhotos } from "./stockphotos";
import { enforceBrand } from "./brand";
import { bindContacts } from "./contactbind";
import { safeDataUris } from "./htmlfix";
import { forKind } from "./universal";
import { ACCESSIBILITY, ANTI_SLOP, COLOUR, CRAFT, LAYOUT, MOTION, RESPONSIVE, TYPOGRAPHY } from "./skills";

/* "Build like Claude": one long agent builds the whole website from ONE big prompt (claudeprompt.ts), the way Claude works when a person pastes a good brief: it opens
   the reference in a real browser and scrolls through it, reads the client's own website, writes every file, opens its own result at the same scroll positions,
   runs the checks and the click tests, and fixes what is wrong, again and again. The deterministic repairs (brand colour, the client's contacts, safe data
   addresses, unused kit modules) run afterwards, because they must not depend on a model remembering them. */

export type ClaudeBuildOptions = { existing?: string; clientSite?: string; logo?: { name: string; type: string; b64: string }; images?: { name: string; type: string; b64: string }[]; screens?: AIImage[]; prompt?: string; onStep?: (s: string) => void; onFiles?: (files: DraftFile[]) => void };
export type ClaudeBuildResult = { files: DraftFile[]; notes: string[]; prompt: string; steps: number; stopped: string; summary: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isEl = (n: AnyNode): n is Element => n.type === "tag";
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const ext = (t: string) => (t === "image/png" ? "png" : t === "image/webp" ? "webp" : "jpg");
/** Files the agent may write: pages at the top level, its own css and js, and drawn pictures. The kit and the libraries are added by their own tools and stay as tested. */
const WRITABLE = /^([a-z0-9][a-z0-9-]*\.html|css\/[a-z0-9][a-z0-9._-]*\.css|js\/[a-z0-9][a-z0-9._-]*\.js|images\/[a-z0-9][a-z0-9._-]*\.svg)$/i;
const PROTECTED = /^(css\/kit\.css|js\/kit\.js|js\/vendor\/|css\/vendor\/)/i;

/** A real browser the agent looks through: one page, kept open between looks, so moving between scroll positions is quick. */
class PageCam {
  private b: OpenBrowser | null = null; private dir = ""; private at = { url: "", width: 0 }; private failed = false;
  private async open(): Promise<OpenBrowser | null> {
    if (this.b || this.failed) return this.b;
    this.dir = await mkdtemp(join(tmpdir(), "elanstercms-cam-")); const profile = join(this.dir, ".profile"); await mkdir(profile, { recursive: true });
    this.b = await openBrowser(profile, true); if (!this.b) this.failed = true; return this.b;
  }
  async look(url: string, width: number, scroll: number, label: string): Promise<ToolResult> {
    const b = await this.open(); if (!b) return { text: "No browser is installed on this server, so pages cannot be looked at. Work from the files and run_checks." };
    const { cdp, sessionId: s } = b; const w = width < 600 ? 390 : width < 1000 ? 768 : 1440; const h = w === 390 ? 844 : 900;
    if (this.at.url !== url || this.at.width !== w) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w === 390 }, s);
      const loaded = new Promise<void>((r) => { const off = cdp.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, 20_000); });
      await cdp.send("Page.navigate", { url }, s); await loaded; await wait(1800); this.at = { url, width: w };
    }
    const y = scroll > 0 && scroll <= 1 ? `Math.round(document.documentElement.scrollHeight*${scroll})` : String(Math.max(0, Math.round(scroll)));
    await cdp.send("Runtime.evaluate", { expression: `window.scrollTo(0, ${y})` }, s); await wait(1400);
    const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 70, fromSurface: true }, s) as { data?: string };
    const facts = await cdp.send("Runtime.evaluate", { returnByValue: true, expression: `(function(){var hs=[].slice.call(document.querySelectorAll('h1,h2,h3')).filter(function(e){var r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}).slice(0,6).map(function(e){return e.tagName+': '+(e.innerText||'').replace(/\\s+/g,' ').trim().slice(0,90)});var moving=document.getAnimations?document.getAnimations().length:0;return {y:Math.round(scrollY),height:document.documentElement.scrollHeight,headings:hs,moving:moving,sideways:document.documentElement.scrollWidth>innerWidth+1}})()` }, s) as { result?: { value?: { y: number; height: number; headings: string[]; moving: number; sideways: boolean } } };
    const f = facts.result?.value;
    return { text: `${label} at ${w}px wide, scrolled to ${f?.y ?? 0}px of ${f?.height ?? "?"}px.${f?.headings?.length ? ` Headings in view: ${f.headings.join(" | ")}.` : ""} Animations running now: ${f?.moving ?? 0}.${f?.sideways ? " The page scrolls sideways at this width." : ""}`, images: shot.data ? [{ type: "image/jpeg", b64: shot.data }] : [] };
  }
  async close() { await this.b?.close(); this.b = null; if (this.dir) await rm(this.dir, { recursive: true, force: true }).catch(() => {}); }
}

/** The words and links of one page of the client's own website (same site only, public addresses only). */
async function readPage(url: string): Promise<string> {
  const r = await safeFetch(url, { maxBytes: 2_000_000, timeoutMs: 15_000, headers: { "user-agent": "ElansterCMS-Research/1.0", accept: "text/html,*/*" } });
  if (!r.ok) return `That page answered ${r.status}.`;
  const doc = parseDocument(r.text()); const lines: string[] = []; const links = new Set<string>(); const base = r.url;
  const text = (n: AnyNode): string => (n.type === "text" ? (n as unknown as { data: string }).data : isEl(n) && !/^(script|style|svg|noscript|template)$/.test(n.name) ? n.children.map(text).join(" ") : "");
  const walk = (ns: AnyNode[]) => { for (const n of ns) { if (!isEl(n)) continue; if (/^(script|style|svg|noscript|template)$/.test(n.name)) continue;
    if (/^(h[1-6]|p|li|blockquote|address|figcaption|td|th|button|summary)$/.test(n.name)) { const t = flat(text(n)); if (t.length > 1 && lines[lines.length - 1] !== t) lines.push(/^h/.test(n.name) ? `## ${t}` : t); if (n.name !== "li") continue; }
    if (n.name === "a" && n.attribs.href) { try { const u = new URL(n.attribs.href, base); if (u.host === base.host && !/\.(pdf|jpe?g|png|gif|webp|svg|zip|mp4)$/i.test(u.pathname)) links.add(u.toString().replace(/#.*$/, "")); } catch { /* skip */ } }
    walk(n.children); } };
  walk(doc.children);
  return `${lines.join("\n").slice(0, 15_000)}\n\nLINKS ON THIS PAGE (same site):\n${[...links].slice(0, 40).join("\n")}`;
}

export async function claudeBuild(ref: Ref, brief: Brief, o: ClaudeBuildOptions = {}): Promise<ClaudeBuildResult> {
  const notes: string[] = []; const step = o.onStep ?? (() => {});
  // the client's own pictures go in first, so the agent can place them
  const start: DraftFile[] = [];
  if (o.logo) start.push({ path: `images/logo.${ext(o.logo.type)}`, content: o.logo.b64, b64: true });
  (o.images ?? []).slice(0, 12).forEach((im, i) => start.push({ path: `images/photo-${i + 1}.${ext(im.type)}`, content: im.b64, b64: true }));
  const state = { files: start }; const credits: string[] = [];

  step("Looking at the reference in a browser…");
  const intel = await refIntel(ref).catch(() => null);
  const prompt = o.prompt?.trim() || buildClaudePrompt({ ref, brief, existing: o.existing, clientSite: o.clientSite, ownImages: start.filter((f) => f.path.startsWith("images/photo-")).map((f) => f.path), hasLogo: !!o.logo, screens: o.screens?.length });
  // five representative screenshots (top, middle, bottom, a moving moment, the phone), each named exactly as attached
  const picked = pickReferenceShots((intel?.shots ?? []).map((s, i) => ({ s, label: intel?.shotLabels?.[i] ?? "the reference" })), intel?.shotLabels ?? [], 5);
  const task = `${prompt}${intel?.facts ? `\n\nMEASURED ON THE REFERENCE (a real browser, before you started)\n${picked.length ? `The ${picked.length} attached picture(s), in order: ${picked.map((p, i) => `${i + 1}) ${p.label}`).join("; ")}. Use look_at_reference to see any other part.\n` : ""}${intel.facts}` : ""}`;

  const refBase = ref.preview && /^https:\/\//i.test(ref.preview) ? new URL(ref.preview) : null;
  const clientBase = o.clientSite ? (() => { try { return new URL(/^https?:\/\//i.test(o.clientSite!) ? o.clientSite! : `https://${o.clientSite}`); } catch { return null; } })() : null;
  const cam = new PageCam(); const textFiles = () => state.files.filter((f) => !f.b64);
  const changed = () => o.onFiles?.(state.files);
  const put = (path: string, content: string, b64 = false) => { state.files = state.files.some((f) => f.path === path) ? state.files.map((f) => (f.path === path ? { path, content, ...(b64 ? { b64: true } : {}) } : f)) : [...state.files, { path, content, ...(b64 ? { b64: true } : {}) }]; };

  const tools: Tool[] = [
    { name: "list_files", description: "List every file of the website being built, with sizes.", parameters: { type: "object", properties: {} },
      run: async () => ({ text: state.files.length ? state.files.map((f) => `${f.path} (${f.b64 ? "picture" : `${f.content.length} chars`})`).join("\n") : "No files yet." }) },
    { name: "read_file", description: "Read one text file of the website (60,000 characters per call; use offset for longer files).", parameters: { type: "object", properties: { path: { type: "string" }, offset: { type: "number" } }, required: ["path"] },
      run: async (a) => { const f = textFiles().find((x) => x.path === String(a.path)); if (!f) return { text: `No text file called ${String(a.path)}.` }; const at = Math.max(0, Number(a.offset) || 0); const part = f.content.slice(at, at + 60_000); return { text: part + (at + 60_000 < f.content.length ? `\n[continues: call again with offset ${at + 60_000}]` : "") }; } },
    { name: "write_file", description: "Create or replace one file with its COMPLETE content: a page (name.html at the top level), css/*.css, js/*.js or a drawn picture images/*.svg.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
      run: async (a) => {
        const path = String(a.path).replace(/^\.?\//, ""), content = String(a.content ?? "");
        if (!WRITABLE.test(path) || PROTECTED.test(path)) return { text: `You may write pages (name.html), css/*.css, js/*.js and images/*.svg, not ${path}. The kit and libraries come from add_motion_kit and add_library.` };
        if (!content.trim()) return { text: "Empty content was rejected." };
        // the file's own rules (no outside scripts or stylesheets, no unsafe code); the whole-site rules (index.html exists) are for the finished site, not for each write
        if (/\.(html|css|js)$/i.test(path)) { const ok = checkFiles(path === "index.html" ? [{ path, content }] : [{ path, content }, { path: "index.html", content: "" }]); if (!ok.ok) return { text: `Rejected: ${ok.error}` }; }
        put(path, content); changed(); return { text: `Saved ${path} (${content.length} chars).` };
      } },
    { name: "delete_file", description: "Delete one page, css, js or svg file you wrote (not index.html).", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      run: async (a) => { const path = String(a.path); if (path === "index.html" || !WRITABLE.test(path)) return { text: `${path} cannot be deleted.` }; const had = state.files.length; state.files = state.files.filter((f) => f.path !== path); changed(); return { text: state.files.length < had ? `Deleted ${path}.` : `There was no ${path}.` }; } },
    { name: "look_at_reference", description: "Open the REFERENCE website in a real browser and see it: a screenshot at a width and a scroll position, plus the headings in view and how many animations are running. scroll is pixels, or a fraction of the page from 0 to 1. page is a path on the reference site (default its home page).", parameters: { type: "object", properties: { page: { type: "string" }, width: { type: "number", description: "1440, 768 or 390" }, scroll: { type: "number" } } },
      run: async (a) => {
        if (!refBase) return { text: "This reference has no live website address, so it cannot be opened. Use the pictures and measured facts in the task." };
        let u: URL; try { u = new URL(String(a.page || refBase.pathname), refBase); } catch { return { text: "That is not a page address." }; }
        if (u.host !== refBase.host) return { text: `Only pages of ${refBase.host} can be opened with this tool.` };
        try { await assertPublicUrl(u, true); } catch (e) { return { text: (e as Error).message }; }
        return cam.look(u.toString(), Number(a.width) || 1440, Number(a.scroll) || 0, `The reference ${u.pathname}`);
      } },
    { name: "look_at_site", description: "Open YOUR website as built so far in a real browser and see it: a screenshot at a width and a scroll position (pixels, or 0 to 1 of the page), plus headings in view, running animations and sideways scrolling.", parameters: { type: "object", properties: { page: { type: "string", description: "a page file such as index.html" }, width: { type: "number" }, scroll: { type: "number" } } },
      run: async (a) => {
        if (!state.files.some((f) => /\.html$/i.test(f.path))) return { text: "There is no page yet. Write index.html first." };
        const page = String(a.page || "index.html").replace(/^\/+/, "");
        return withServedSite(state.files, (base) => cam.look(`${base}/${page}`, Number(a.width) || 1440, Number(a.scroll) || 0, `Your site ${page}`));
      } },
    { name: "read_client_page", description: "Read the words and links of a page of the CLIENT's own current website (their content and facts).", parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
      run: async (a) => {
        if (!clientBase) return { text: "No client website was given. Use the client facts in the task." };
        let u: URL; try { u = new URL(String(a.url), clientBase); } catch { return { text: "That is not a page address." }; }
        if (u.host !== clientBase.host) return { text: `Only pages of ${clientBase.host} can be read with this tool.` };
        try { return { text: await readPage(u.toString()) }; } catch (e) { return { text: `It could not be read: ${(e as Error).message}` }; }
      } },
    { name: "run_checks", description: "Run the site's full check: pages, links, phone layout, motion, brand colour, contrast, contacts, AI look, and facts the client did not give. Returns what is not ok.", parameters: { type: "object", properties: {} },
      run: async () => { const cs = [...probeSite(state.files, brief), ...finalVerify(state.files, brief, { existingText: o.existing })]; const bad = cs.filter((c) => c.status !== "ok"); return { text: bad.length ? bad.map((c) => `- [${c.status}] ${c.id}: ${c.label}. ${c.detail}`).join("\n") : `All ${cs.length} checks are ok.` }; } },
    { name: "test_behaviour", description: "Click through the site in a real browser: phone menu, tabs, steppers, filters, typing effects, script errors. Returns what failed.", parameters: { type: "object", properties: {} },
      run: async () => { const r = await behaviourChecks(state.files); if (!r.available) return { text: "No browser is installed on this server." }; const bad = r.checks.filter((c) => c.status !== "ok"); return { text: `Tested: ${r.ran.join(", ") || "nothing interactive found"}.\n${bad.length ? bad.map((c) => `- [${c.status}] ${c.label}: ${c.detail}`).join("\n") : "Everything that was tested works."}` }; } },
    { name: "add_motion_kit", description: "Add tested animation modules (css/kit.css and js/kit.js) and get back how to use them: the data- attributes and classes, and the two tags to put in every page (kit.css BEFORE your style.css, kit.js before </body>).", parameters: { type: "object", properties: { modules: { type: "array", items: { type: "string" } } }, required: ["modules"] },
      run: async (a) => { const mods = pickKit(a.modules); if (!mods.length) return { text: "None of those module names exist." }; const k = buildKit(mods); for (const f of k.files) put(f.path, f.content); changed(); return { text: `Added: ${mods.map((m) => m.id).join(", ")}.\nPut in <head> before your own stylesheet: ${k.head}\nPut before </body>: ${k.body}\n\n${k.doc}` }; } },
    { name: "add_library", description: "Download libraries into the site (js/vendor, css/vendor) and get the tags to add, in order.", parameters: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
      run: async (a) => { const libs = pickLibs(a.ids); if (!libs.length) return { text: "None of those libraries are in the list." }; const r = await vendorLibs(libs); for (const f of r.files) put(f.path, f.content); changed(); const t = vendorTags(state.files); return { text: `Added: ${r.used.map((l) => `${l.name} (${l.license})`).join(", ") || "nothing"}. ${r.notes.join(" ")}\nIn <head>: ${t.head || "(nothing)"}\nBefore your own script: ${t.body}\nHow to use: ${r.used.map((l) => `${l.id}: ${l.usage}`).join(" | ")}` }; } },
    { name: "find_photos", description: "Find free licensed photos (CC0 / public domain) for a subject and add them to images/. Returns their paths. Never use one as the client's own team, customer or building.", parameters: { type: "object", properties: { query: { type: "string" }, count: { type: "number" } }, required: ["query"] },
      run: async (a) => {
        try { const got = await findStockPhotos(String(a.query).slice(0, 60), Math.min(4, Math.max(1, Number(a.count) || 2))); const paths: string[] = [];
          for (const p of got) { const name = `images/stock-${String(a.query).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}-${paths.length + 1}.jpg`; put(name, p.content, true); paths.push(name); credits.push(`${name}: ${p.credit}`); }
          changed(); return { text: paths.length ? `Added ${paths.join(", ")}.` : "No suitable photo was found. Try another subject, or draw the picture in SVG." }; }
        catch (e) { return { text: `The photo search failed: ${(e as Error).message}` }; }
      } },
  ];

  const system = `You are a senior web designer and front-end developer building a client's website with tools, the way a careful person works at a computer: study first, then build, then look at the result and fix it, again and again. You see through look_at_reference and look_at_site; you never claim to have seen what a tool did not show you.

${forKind([TYPOGRAPHY, COLOUR, LAYOUT, MOTION, ANTI_SLOP, CRAFT, RESPONSIVE, ACCESSIBILITY].join("\n\n"), brief.kind)}`;
  const maxSteps = Number(process.env.CLAUDE_MODE_STEPS) || 60; const minutes = Number(process.env.CLAUDE_MODE_MINUTES) || 40;
  step("The AI is studying the reference and building your website (20 to 40 minutes)…");
  let res;
  try {
    res = await runAgent({ system, task, images: [...picked.map((p) => p.s), ...(o.screens ?? []).slice(0, 4)], tools, maxSteps, maxTokens: 32_000, deadlineMs: minutes * 60_000, requestTimeoutMs: 10 * 60_000, tier: "strong", think: true, onStep: (s) => step(`${s.replace(/^Agent step/, "Step")} (of up to ${maxSteps})`) });
  } finally { await cam.close(); }
  if (res.error) notes.push(`The AI stopped early: ${res.error}`);
  if (res.stopped === "steps") notes.push(`The AI used all ${maxSteps} steps. Set CLAUDE_MODE_STEPS higher for more fixing rounds.`);
  if (res.stopped === "time") notes.push(`The AI reached the ${minutes}-minute limit. Set CLAUDE_MODE_MINUTES higher for more time.`);
  if (!state.files.some((f) => f.path === "index.html")) throw new Error(res.error ? `The AI could not build the site: ${res.error}` : "The AI finished without writing index.html.");

  // the repairs that must not depend on the model
  step("Final checks…");
  let files = state.files;
  files = enforceBrand(files, brief.color).files;
  { const c = bindContacts(files, brief); files = c.files; notes.push(...c.notes); }
  files = safeDataUris(files).files;
  { const p = pruneKit(files); files = p.files; if (p.removed.length) notes.push(`Animation modules that no page used were removed: ${p.removed.join(", ")}.`); }
  if (credits.length) files = [...files, { path: "images/CREDITS.txt", content: Buffer.from(`Free online photos used on this site (CC0 / public domain):\n\n${credits.join("\n")}\n`).toString("base64"), b64: true }];
  const left = finalVerify(files, brief, { existingText: o.existing }).filter((c) => c.status === "fail");
  if (left.length) notes.push(`Still to check: ${left.map((c) => `${c.label} (${c.detail.slice(0, 120)})`).join("; ")}.`);
  notes.unshift(`Built by one AI agent in ${res.steps} step(s): ${res.calls.filter((c) => c.name === "write_file").length} file write(s), ${res.calls.filter((c) => /^look_at/.test(c.name)).length} look(s) in the browser, ${res.calls.filter((c) => c.name === "run_checks" || c.name === "test_behaviour").length} check run(s).`);
  return { files, notes, prompt, steps: res.steps, stopped: res.stopped, summary: res.text };
}
