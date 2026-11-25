import { z } from "zod";
import { admin, json } from "@/lib/http";
import { searchRefs } from "@/lib/framerrefs";

const qs = z.object({ q: z.string().trim().max(80).default(""), category: z.string().max(30).default(""), source: z.enum(["", "framer", "webflow"]).default("") });
/** The Framer Inspiration Library: 100 references (links and facts only), searchable and grouped by category. */
export const GET = admin(async (req) => json(searchRefs(qs.parse(Object.fromEntries(new URL(req.url).searchParams)))));
