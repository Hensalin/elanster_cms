import { admin, fail } from "@/lib/http";
import { buildAnswers, findTemplate, generateFiles } from "@/lib/templates";
import { zip } from "@/lib/zip";

/** The template as a ZIP of real website files (sample answers filled in), ready to open locally or upload anywhere. */
export const GET = admin<{ params: Promise<{ slug: string }> }>(async (_r, ctx) => {
  const t = await findTemplate((await ctx.params).slug); if (!t) return fail("Template not found", 404);
  const { vars } = buildAnswers(t, {}, "Your Business");
  const body = zip(await generateFiles(t, vars));
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${t.slug}.zip"`, "Cache-Control": "private, no-store" } });
});
