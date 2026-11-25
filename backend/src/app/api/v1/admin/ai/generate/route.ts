import { z } from "zod";
import { admin, fail, json } from "@/lib/http";
import { briefSchema, buildDesign } from "@/lib/aibrief";
import { checkFiles, generateSite, hasAiKey } from "@/lib/aisite";
import { buildMasterPrompt, MASTER_SYSTEM } from "@/lib/masterprompt";
import { completeSite } from "@/lib/sitecomplete";

export const maxDuration = 300;
const body = z.object({ brief: briefSchema, previous: z.object({ files: z.array(z.object({ path: z.string().max(100), content: z.string().max(4_000_000), b64: z.boolean().optional() })).max(80), feedback: z.string().trim().min(3).max(1500) }).optional() });

/** Builds the website with AI (or changes the last result when `previous` is given). Nothing is saved yet: the person looks at it first. */
export const POST = admin(async (req) => {
  if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
  const d = body.parse(await req.json());
  let previous = d.previous;
  // Pictures are never sent to the AI (they are base64 and would only cost tokens); the draft keeps them (drafts/[id] PUT).
  if (previous) { const text = previous.files.filter((f) => !f.b64 && !/^images\//i.test(f.path) && !/\.(png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|mp4)$/i.test(f.path));
    const c = checkFiles(text); if (!c.ok) return fail(c.error, 422); previous = { files: c.files, feedback: previous.feedback }; }
  // One short master prompt (masterprompt.ts) for both a new site and a change.
  try {
    const files = await generateSite(buildMasterPrompt({ brief: d.brief, design: buildDesign(d.brief) }), previous, MASTER_SYSTEM);
    if (previous) return json({ files });   // a change request keeps exactly what the AI returned
    const done = await completeSite(files, d.brief);   // a new site: pages the AI left out are written afterwards
    return json({ files: done.files, notes: done.notes });
  }
  catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
