import { z } from "zod";
import { admin, fail, json } from "@/lib/http";
import { importSite } from "@/lib/siteimport";
import { hit } from "@/lib/ratelimit";

export const maxDuration = 90;
const body = z.object({ url: z.string().trim().min(4).max(300) });

/** Reads the client's current live website (words, contact details, logo, colour, photos) so the form can be filled from it. Public pages only; private addresses are refused. */
export const POST = admin(async (req, _c, user) => {
  const { url } = body.parse(await req.json());
  if (await hit(`import:${user.id}`, 20, 3_600_000)) return fail("Limit reached: 20 website reads per hour. Try again later.", 429);
  try { return json(await importSite(url)); } catch (e) { return fail((e as Error).message, 422); }
}, { superOnly: true });
