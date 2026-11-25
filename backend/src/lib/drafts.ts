import { z } from "zod";
import { buildAnswers, findTemplate, generateFiles } from "./templates";
import type { DraftFile } from "@/db/schema";

export const fileSchema = z.object({ path: z.string().max(120), content: z.string().max(12_000_000), b64: z.boolean().optional() });
const TEXT = /\.(html?|css|js|json|xml|txt|svg|md|webmanifest)$/i;

/** A template with the client's answers filled in, as draft files (text stays text, pictures and fonts become base64). */
export async function renderTemplateDraft(slug: string, answers: Record<string, string>, name: string): Promise<{ files: DraftFile[] } | { error: string }> {
  const t = await findTemplate(slug); if (!t) return { error: "That template does not exist" };
  const { vars, missing } = buildAnswers(t, answers, name);
  if (missing.length) return { error: `Please answer: ${missing.join(", ")}` };
  const files = (await generateFiles(t, vars)).map((f): DraftFile => TEXT.test(f.path) ? { path: f.path, content: f.content.toString("utf8") } : { path: f.path, content: f.content.toString("base64"), b64: true });
  return { files };
}
export const toBuffer = (f: DraftFile) => Buffer.from(f.content, f.b64 ? "base64" : "utf8");
