import { z } from "zod";
import { admin, fail, json } from "@/lib/http";
import { indexFormFill, isProductIndex, parseProductIndex } from "@/lib/productindex";

const body = z.object({
  text: z.string().min(20).max(40_000),
  /** what the form already holds: an index value never overwrites a typed one silently, it is returned as a conflict */
  form: z.record(z.string(), z.union([z.string(), z.array(z.string())])).default({}),
});

/** Reads a product index file (docs/product-index-template.md): what was understood, what is missing, the form values it fills and any conflict with what was typed. No AI. */
export const POST = admin(async (req) => {
  const d = body.parse(await req.json());
  if (!isProductIndex(d.text)) return fail('This is not a product index: the file must start with "# PRODUCT INDEX". Download the template and fill it in.', 422);
  const r = parseProductIndex(d.text); const fill = indexFormFill(r.index);
  const same = (a: string | string[], b: string | string[]) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a.trim().toLowerCase()) === JSON.stringify(Array.isArray(b) ? [...b].sort() : String(b).trim().toLowerCase());
  const conflicts: { field: string; form: string; index: string }[] = [];
  for (const [k, v] of Object.entries(fill)) {
    const had = d.form[k]; const typed = Array.isArray(had) ? had.length > 0 : !!had?.trim();
    if (typed && k !== "color" && k !== "tone" && k !== "language" && !same(had!, v)) conflicts.push({ field: k, form: Array.isArray(had) ? had.join(", ") : had!, index: Array.isArray(v) ? v.join(", ") : v });
  }
  return json({ understood: r.understood, missing: r.missing, warnings: r.warnings, fill, conflicts, screens: r.index.screens.map((s) => s.name) });
}, { superOnly: true });
