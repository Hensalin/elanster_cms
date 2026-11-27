/* Screenshots two live sites at the same scroll positions (desktop 1440) so a reference and a site built from it can be compared side by side.
   Usage: npx tsx bench/twoshots.ts <out-dir> <url-a> <url-b> */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openBrowser } from "../src/lib/rendercheck";

const [out = "../reports/compare", ...urls] = process.argv.slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
(async () => {
  mkdirSync(out, { recursive: true });
  const b = await openBrowser(mkdtempSync(join(tmpdir(), "twoshots-")), true); if (!b) throw new Error("no browser");
  const { cdp, sessionId: s } = b;
  for (const [i, url] of urls.entries()) {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, s);
    const loaded = new Promise<void>((r) => { const off = cdp.on("Page.loadEventFired", () => { off(); r(); }); setTimeout(() => { off(); r(); }, 25_000); });
    await cdp.send("Page.navigate", { url }, s); await loaded; await wait(3000);
    const h = ((await cdp.send("Runtime.evaluate", { returnByValue: true, expression: "document.documentElement.scrollHeight" }, s)) as { result: { value: number } }).result.value;
    // walk down slowly so scroll-triggered animations run, like a person scrolling
    for (let y = 0; y < h; y += 450) { await cdp.send("Runtime.evaluate", { expression: `window.scrollTo(0,${y})` }, s); await wait(250); }
    for (let n = 0, y = 0; y < h; n++, y += 900) {
      await cdp.send("Runtime.evaluate", { expression: `window.scrollTo(0,${y})` }, s); await wait(1600);
      const shot = (await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 60 }, s)) as { data: string };
      writeFileSync(join(out, `${String.fromCharCode(97 + i)}-${String(n).padStart(2, "0")}.jpg`), Buffer.from(shot.data, "base64"));
    }
    console.log(url, h);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
