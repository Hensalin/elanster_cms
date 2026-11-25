import { z } from "zod";
import { admin, json } from "@/lib/http";
import { search } from "@/lib/gallery";

const qs = z.object({
  q: z.string().trim().max(80).default(""), category: z.string().max(60).default(""), style: z.string().max(30).default(""),
  price: z.enum(["all", "free", "paid"]).default("all"), sort: z.enum(["trending", "best", "recent", "name", "price-low", "price-high"]).default("trending"),
  page: z.coerce.number().int().min(1).max(500).default(1), limit: z.coerce.number().int().min(1).max(60).default(24),
});
/** The template gallery: a light, searchable, filtered, sorted and paged list (the questions are fetched with one template). */
export const GET = admin(async (req) => json(await search(qs.parse(Object.fromEntries(new URL(req.url).searchParams)))));
