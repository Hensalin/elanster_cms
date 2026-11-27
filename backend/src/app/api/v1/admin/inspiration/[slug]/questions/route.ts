import { z } from "zod";
import { admin, fail, json } from "@/lib/http";
import { findRef } from "@/lib/framerrefs";
import { hasAiKey } from "@/lib/aisite";
import { generateQuestions } from "@/lib/aiquestions";

const body = z.object({
  purpose: z.string().trim().min(2).max(80), name: z.string().trim().min(2).max(80), about: z.string().trim().min(10).max(1200),
  audience: z.string().trim().max(300).default(""), services: z.string().trim().max(1500).default(""), tone: z.string().trim().max(30).default(""),
  existing: z.string().trim().max(40_000).default(""), pages: z.array(z.string().trim().max(40)).max(14).default([]),
});
/** Tailored follow-up questions for this one business (not the reference) — the reference is only checked to exist, keeping this route under the redesign workflow. */
export const POST = admin<{ params: Promise<{ slug: string }> }>(async (req, ctx) => {
  if (!findRef((await ctx.params).slug)) return fail("Reference not found", 404);
  if (!hasAiKey()) return fail("The AI is not connected yet. Add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to the backend settings.", 422);
  const d = body.parse(await req.json());
  try { return json({ questions: await generateQuestions(d) }); } catch (e) { return fail((e as Error).message, 502); }
}, { superOnly: true });
