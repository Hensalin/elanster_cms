/* Checks that a look anchored on a heading lands on that section of a builder page. Usage: npx tsx bench/comparetest.ts */
import { writeFileSync } from "node:fs";
(async () => {
  const mod = await import("../src/lib/claudebuild");
  const Cam = (mod as unknown as { PageCam?: new () => { look: (...a: unknown[]) => Promise<{ text: string; images?: { b64: string }[] }>; close: () => Promise<void> } }).PageCam;
  if (!Cam) { console.log("PageCam is not exported"); return; }
  const cam = new Cam();
  for (const [h, f] of [["Choose The Pricing Plan That Fits Your Financial Goals", "s6"], ["Trusted Feedback From Our Happy Clients", "s7"]]) {
    const r = await cam.look("https://coincraft.webflow.io/", 1440, 0, h, h); console.log(r.text); if (r.images?.[0]) writeFileSync(`../reports/compare/anchor-${f}.jpg`, Buffer.from(r.images[0].b64, "base64"));
  }
  await cam.close();
})();
