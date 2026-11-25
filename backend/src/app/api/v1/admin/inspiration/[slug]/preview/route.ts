import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { previewUrlFor } from "@/lib/inspiration";

/** The address of the creator's own public preview, so it can be shown inside the CMS as a live frame. */
export const GET = admin<{ params: Promise<{ slug: string }> }>(async (_r, ctx) => {
  const ref = findRef((await ctx.params).slug); if (!ref) return fail("Reference not found", 404);
  return json({ url: await previewUrlFor(ref) });
});
