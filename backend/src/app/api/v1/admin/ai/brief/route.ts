import { admin, json } from "@/lib/http";
import { briefSchema, buildDesign, buildPrompt } from "@/lib/aibrief";
import { hasAiKey } from "@/lib/aisite";

/** The client's answers → design.json and PROMPT.md (no AI is called, so this is instant and free). */
export const POST = admin(async (req) => {
  const brief = briefSchema.parse(await req.json()); const design = buildDesign(brief);
  return json({ design, promptMd: buildPrompt(brief, design), aiReady: hasAiKey() });
}, { superOnly: true });
