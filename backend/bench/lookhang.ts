/* Finds which browser call freezes look_at_site: serves a built site and runs the same steps as PageCam, timing each one.
   Usage: npx tsx bench/lookhang.ts bench/out/claude-smoke index.html 0.5 */
import { readdirSync, readFileSync, statSync, mkdtempSync } from "node:fs";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { openBrowser, withServedSite } from "../src/lib/rendercheck";

const [dir = "bench/out/claude-smoke", page = "index.html", ...scrolls] = process.argv.slice(2);
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(dir).map((p) => ({ path: relative(dir, p).replace(/\\/g, "/"), content: readFileSync(p, "utf8") }));
const timed = async <T>(label: string, p: Promise<T>) => { const t = Date.now(); try { const r = await p; console.log(`${label}: ${Date.now() - t} ms`); return r; } catch (e) { console.log(`${label}: FAILED after ${Date.now() - t} ms (${(e as Error).message})`); throw e; } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await openBrowser(mkdtempSync(join(tmpdir(), "lookhang-")), true); if (!b) throw new Error("no browser");
  const { cdp, sessionId: s } = b;
  const pause = Number(process.env.PAUSE_SEC) || 0;
  for (const sc of (scrolls.length ? scrolls : ["0", "0.5", "1"]).map(Number)) {
    await withServedSite(files as never, async (base) => {
      console.log(`--- ${page} at ${sc}`);
      await timed("setDeviceMetrics", cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, s, 30_000));
      const loaded = new Promise<void>((r) => { const off = cdp.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, 20_000); });
      await timed("navigate", cdp.send("Page.navigate", { url: `${base}/${page}` }, s, 30_000)); await timed("load", loaded); await wait(1800);
      await timed("scroll", cdp.send("Runtime.evaluate", { expression: `window.scrollTo(0, Math.round(document.documentElement.scrollHeight*${sc}))` }, s, 30_000)); await wait(1400);
      await timed("finish animations", cdp.send("Runtime.evaluate", { expression: `(document.getAnimations?document.getAnimations():[]).forEach(function(a){try{var t=a.effect&&a.effect.getComputedTiming();if(t&&isFinite(t.endTime))a.finish()}catch(e){}})` }, s, 30_000));
      await timed("screenshot fromSurface", cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 70, fromSurface: true }, s, 30_000)).catch(() => {});
      await timed("screenshot plain", cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 70 }, s, 30_000)).catch(() => {});
    }); if (pause) { console.log(`(idle ${pause} s)`); await wait(pause * 1000); }
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
