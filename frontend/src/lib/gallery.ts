export type Card = { slug: string; name: string; category: string; creator: string; description: string; style: string; price: number; added: string; tags: string[] };
export const pretty = (c: string) => c.split("-").map((w) => w.replace(/^\w/, (x) => x.toUpperCase())).join(" ");
export const priceText = (p: number) => (p ? `₹${p.toLocaleString("en-IN")}` : "Free");
export const prevUrl = (slug: string, page = "index.html") => `/api/v1/admin/templates/preview/${slug}/${page}`;
export type Home = { total: number; free: number; premium: number; trending: Card[]; popular: Card[]; recent: Card[]; freeList: Card[]; premiumList: Card[];
  categories: { slug: string; count: number; sample: string }[]; creators: { name: string; count: number; categories: number }[] };
export type Ref = { source: "framer" | "webflow" | "other"; sourceLabel?: string; preview?: string; thumb?: string; price?: number | null; slug: string; name: string; creator: string | null; categories: string[]; categoryLabels: string[]; url: string; description: string; tags: string[]; status: string };
/** Where a reference was listed: "Framer", "Webflow", or the store or award gallery a church listing came from (e.g. "ThemeForest", "Awwwards"). */
export const srcName = (r: Ref) => r.sourceLabel ?? (r.source === "webflow" ? "Webflow" : "Framer");
export type Analysis = Record<"overview" | "layout" | "hero" | "navigation" | "typography" | "colour" | "spacing" | "cards" | "sections" | "animation" | "responsive" | "basis", string>;
