import { admin } from "@/lib/http";
import { buildAnswers, findTemplate, generateOne } from "@/lib/templates";

const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", txt: "text/plain; charset=utf-8", xml: "application/xml",
};

/** Shows a template with its sample answers, so the gallery can preview it: /api/v1/admin/templates/preview/<template>/index.html */
export const GET = admin<{ params: Promise<{ slug: string; path?: string[] }> }>(async (_req, ctx) => {
  const { slug, path } = await ctx.params;
  const t = await findTemplate(slug); if (!t) return new Response("Not found", { status: 404 });
  const { vars } = buildAnswers(t, {}, "Your Business");
  const file = await generateOne(t, vars, path?.length ? path.join("/") : "index.html");
  if (!file) return new Response("Not found", { status: 404 });
  const ext = (path?.at(-1) ?? "index.html").split(".").pop()!.toLowerCase();
  return new Response(new Uint8Array(file), { headers: { "Content-Type": MIME[ext] ?? "application/octet-stream", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300" } });
});
