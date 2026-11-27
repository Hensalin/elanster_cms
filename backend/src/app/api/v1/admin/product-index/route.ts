import { z } from "zod";
import { admin, fail, json } from "@/lib/http";
import { indexDraftFromHtml, indexFormFill, isProductIndex, parseProductIndex } from "@/lib/productindex";

const body = z.object({
  /** a product index (markdown), or the client's own homepage as HTML: then its theme and words become a first index */
  text: z.string().min(20).max(400_000),
  fileName: z.string().max(200).default(""),
  /** what the form already holds: an index value never overwrites a typed one silently, it is returned as a conflict */
  form: z.record(z.string(), z.union([z.string(), z.array(z.string())])).default({}),
});

/** Reads a product index file (docs/product-index-template.md) or a homepage HTML file: what was understood, what is missing, the form values it
    fills and any conflict with what was typed. For HTML the index text it made is returned too, so the form keeps that (not the raw page). No AI. */
export const POST = admin(async (req) => {
  const d = body.parse(await req.json());
  const html = /^\s*(<!doctype html|<html|<head|<body)/i.test(d.text) || /\.html?$/i.test(d.fileName);
  let text = d.text; let notes: string[] = [];
  if (html) { const r = indexDraftFromHtml(d.text, d.fileName || "your page"); text = r.text; notes = r.notes; }
  else if (d.text.length > 40_000) return fail("The product index is longer than 40,000 characters. Shorten it, or move long lists into fewer lines.", 422);
  if (!isProductIndex(text)) return fail('This is not a product index or an HTML page: the file must start with "# PRODUCT INDEX" (download the template) or be your homepage saved as .html.', 422);
  const r = parseProductIndex(text); const fill = indexFormFill(r.index);
  const same = (a: string | string[], b: string | string[]) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a.trim().toLowerCase()) === JSON.stringify(Array.isArray(b) ? [...b].sort() : String(b).trim().toLowerCase());
  const conflicts: { field: string; form: string; index: string }[] = [];
  for (const [k, v] of Object.entries(fill)) {
    const had = d.form[k]; const typed = Array.isArray(had) ? had.length > 0 : !!had?.trim();
    if (typed && k !== "color" && k !== "tone" && k !== "language" && !same(had!, v)) conflicts.push({ field: k, form: Array.isArray(had) ? had.join(", ") : had!, index: Array.isArray(v) ? v.join(", ") : v });
  }
  const t = r.index.theme;
  return json({
    understood: r.understood, missing: r.missing, warnings: [...notes, ...r.warnings], fill, conflicts, screens: r.index.screens.map((s) => s.name),
    fromHtml: html, indexText: text,
    theme: { colours: t.colours, headingFont: t.headingFont, radius: t.radius, motion: t.motion },
  });
}, { superOnly: true });
