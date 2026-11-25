import { admin, json } from "@/lib/http";
import { home } from "@/lib/gallery";

/** Marketplace home: trending, popular, recent, free, premium, categories and creators, all from the real catalogue. */
export const GET = admin(async () => json(await home()));
