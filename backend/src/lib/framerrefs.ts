/* FRAMER INSPIRATION LIBRARY: references to real listings in the public Framer Marketplace.
   These are links and facts only (name, creator, category), taken from Framer's public marketplace pages on 2026-11-23.
   No template files, no creator images and no source code are stored or copied. Preview images are left out because creators own them,
   so every reference shows a neutral placeholder and links to the original listing.
   Entry = [slug, name, creator|null, framer category keys, note]. Creator is null when it was not read from the listing. Nothing is guessed. */
type E = [string, string, string | null, string[], string?];
const LIST: E[] = [
  ["asher-vale", "Asher Vale", "Asad Khaleel", []], ["mirelle", "Mirelle", "Lunis Design", []], ["finn", "Finn", "Typefool", []], ["feminist", "Feminist", "Bilal", ["education"]],
  ["forma-designn-studio", "Forma Designn Studio", "Artificer Design Agency LLC", ["creative"]], ["spector", "Spector", "Tamas Bodo", []], ["yuya", "YUYA", "Peter Hodak", []],
  ["carme", "Carme", "CocoBasic", []], ["le-reve", "Le Reve", "Arian", []], ["ekon", "Ekon", "Adheeb Hameed", []], ["brog", "Brog", "Alireza Sinaei", []],
  ["nouva", "Nouva", "Kadir Calik", ["ai", "landing-page"]], ["saasbright", "Saasbright", "John Nicholson", ["saas"]], ["slab", "Slab™", "Flowit Supply", []],
  ["nostalgia-computer", "Nostalgia Computer", "Real Mehedi", []], ["agenciex", "Agenciex", "Anvics", []], ["velia", "Velia", "NS. Studio", []], ["agent-kit", "Agent Kit", "Shouvik Biswas", ["ai"]],
  ["creatie", "Creatie", "Talha Nawaz", []], ["primavera-collection", "Primavera Collection", "Oleksandr Demydov", ["ecommerce"]], ["lottie", "Lottie", "Ambie", []],
  ["caspia", "CASPIA", "Lunis Design", []], ["titarvl", "TITARVL", "Titarvl", []], ["tabfolio-pro", "Tabfolio Pro", "Sebastian", []], ["nuance", "Nuance", "ARUNVIKRAM S", []],
  ["monodrift", "Monodrift", "Tamas Bodo", []], ["impact-flow", "Impact Flow", "Artificer Design Agency LLC", []], ["kora", "Kora", "Joseph Alexander", []], ["freeland", "Freeland", "Bestlooker", []],
  ["velorn", "Velorn", "Gennady Muzych", ["creative"]], ["cursor", "Cursor", "Will Maruiti", ["ai"]], ["aren-vale", "Aren Vale", "Nurmukhammad", []], ["formo", "Formo", "Kadir Calik", []],
  ["menoa", "Menoa", "Lazar Filipović", []], ["soren", "Soren", "Bryn Taylor", ["landing-page"]], ["ma-l-blanc", "Maël Blanc", "Jamik", []], ["portfolder", "Portfolder", "Thanh Tran", []],
  ["maxima", "Maxima", "Josh", []], ["amble-shoo", "Amble Shoo", "Visuvate Studio", ["ecommerce"]], ["byline", "Byline", "Firdavs Abdunazarov", []], ["juliand", "Juliand", "Mahdi Mezelli", []],
  ["korda", "Korda", "Lunis Design", []], ["dock", "Dock", "Atypikal Agency", []], ["folio-saki", "folio - saki", "sakin kumar", []], ["folioir", "Folioir", "Real Mehedi", ["creative"]],
  ["platform", "Platform", "Tamas Bodo", ["saas"]], ["dentelle-oral-clinic", "Dentelle Oral Clinic", "Artificer Design Agency LLC", []], ["noa-vellmar", "Noa Vellmar", "Flowmance", []],
  ["p-michel", "P. Michel", "Bestlooker", []], ["souma", "Souma", "Gennady Muzych", ["landing-page"]], ["glover", "Glover®", "Zain Malik", []], ["visual-frame", "Visual frame", "Emon", []],
  ["consilioo", "Consilioo", "Bob", ["business"]], ["accrue-pro", "Accrue Pro", "Amani Studio", ["ai"]], ["atlas-studio", "Atlas Studio", "Bryn Taylor", []], ["umbra-studio", "Umbra Studio", "Jamik", []],
  ["casa-interior", "Casa Interior", "Magdalena Wołowiec", []], ["k-nstler", "Künstler", "Soo Lee", []], ["studio-hrse", "Studio HRSE", "Matheus Brandão", []], ["beetle-pro", "Beetle Pro", "Md Muminul Hasan Khan", ["ecommerce"]],
  ["merce-des-benz", "MERCE des BENZ*", "Titarvl", []], ["mondragon", "Mondragon", "Sabo Sugi", []], ["inora", "INORA®", "Sidhanth Suman", []], ["folira-lite", "Folira Lite", "Lunis Design", []],
  ["vertical", "Vertical", "Tamas Bodo", []], ["greenkeeper", "GreenKeeper", "Matt", []], ["dropday-sudiv", "Dropday Sudiv", "surya selvi", ["ecommerce"]], ["rondo", "Rondo", "Nurmukhammad", []],
  ["veyro-pro", "Veyro Pro", "Md Muminul Hasan Khan", ["saas"]],
  // read from each listing page
  ["citebound", "Citebound", "Firdavs Abdunazarov", ["marketing"], "AI search, SEO and GEO agency site"], ["visability", "Visability", "James Hicks", ["agency"]],
  ["selene", "Selene", "Ramish Aziz", ["saas"], "AI SaaS"], ["norvin", "Norvin", "NFrame", ["agency"], "Portfolio-style website"],
  // names and slugs from Framer's category pages (creator not read)
  ["metrivo-untangle", "Metrivo - Untangle", null, ["saas"]], ["talvoriq", "Talvoriq", null, ["saas"]], ["wedge", "Wedge", null, ["saas"]], ["zenflo", "ZenFlo", null, ["saas"]],
  ["conduit", "Conduit", null, ["ai"]], ["message", "Message", null, ["ai", "landing-page"]], ["orynthiq", "Orynthiq", null, ["ai"]],
  ["workshop", "Workshop", null, ["education"]], ["lerova", "LEROVA", null, ["education"]], ["talkee", "Talkee", null, ["education"]],
  ["pitch", "Pitch", null, ["creative"]], ["origin-studio", "Origin® Studio", null, ["creative"]], ["nubo", "Nubo", null, ["landing-page"]], ["overtake", "Overtake", null, ["landing-page"]],
  ["kannelur", "Kannelur", null, ["ecommerce"]], ["satin", "Satin", null, ["ecommerce"]], ["scissor", "Scissor", null, ["ecommerce"]],
  ["palazzo", "PALAZZO", null, ["restaurant"]], ["vardag", "Vardag", null, ["restaurant"]], ["bordo", "Bordo", null, ["restaurant"]], ["la-brisa", "La Brisa", null, ["restaurant"]],
  ["aligno", "Aligno", null, ["business"]], ["consultpro", "ConsultPro", null, ["business"]],
  ["bldr", "BLDR", null, ["business"]],
  ["lexexge", "LexExge", null, ["business"]],
  ["anticode", "Anticode", null, ["business"]],
  ["nord-consultlng", "NORD CONSULTlNG", null, ["business"]],
  ["openbrief", "Openbrief", null, ["business"]],
  ["aldreen", "Aldreen", null, ["business"]],
  ["consulting", "Consulting", null, ["business"]],
  ["vertex-consult", "Vertex Consult", null, ["business"]],
  ["consultant-website", "Consultant Website", null, ["business"]],
  ["irongrid", "Irongrid", null, ["business"]],
  ["covenant", "Covenant", null, ["business"]],
  ["arda-aris", "Arda Aris", null, ["business"]],
  ["kelvora", "KELVORA", null, ["business"]],
  ["elevra-consult", "Elevra Consult", null, ["business"]],
  ["scope-advisory", "SCOPE Advisory", null, ["business"]],
  ["gridfly", "GridFly", null, ["business"]],
  ["unfixed", "UNFIXED", null, ["business"]],
  ["hanzo", "Hanzo", null, ["business"]],
  ["nexa", "Agel", null, ["business"]],
  ["greenroots", "Greenroots", null, ["business"]],
  ["margin-advisory", "Margin Advisory", null, ["business"]],
  ["all-natural", "All Natural™", null, ["business"]],
  ["knack", "Knack", null, ["business"]],
  ["grow-fast", "Grow Fast", null, ["business"]],
  ["tandem", "Tandem", null, ["business"]],
  ["clientix", "Clientix", null, ["business"]],
  ["northpoint-consult", "Northpoint Consult", null, ["business"]],
  ["coreline-venture", "CoreLine Venture", null, ["business"]],
  ["northlane", "Northlane", null, ["business"]],
  ["thornhill", "Thornhill", null, ["business"]],
  ["adverino", "Adverino", null, ["business"]],
  ["optimize", "Optimize", null, ["business"]],
  ["recruitment-company", "Recruitment Company", null, ["business"]],
  ["arlo", "Arlo", null, ["business"]],
  ["balsakstudio", "Balsakstudio", null, ["business"]],
  ["supplystore", "SupplyStore", null, ["business"]],
  ["tech-wave", "Tech Wave", null, ["business"]],
  ["ordinary-cv", "Ordinary CV", null, ["business"]],
  ["funnelz", "Funnelz", null, ["business"]],
  ["agentra-advisory", "Agentra Advisory", null, ["business"]],
  ["aiq", "AIQ", null, ["business"]],
  ["flooring-company", "Flooring Company", null, ["business"]],
  ["ora", "Ora", null, ["business"]],
  ["keel-partners", "Keel Partners", null, ["business"]],
  ["cresta", "Cresta", null, ["business"]],
  ["advocacy", "Advocacy", null, ["business"]],
  ["consultants", "Consultants", null, ["business"]],
  ["alder-co", "Alder & Co.", null, ["business"]],
  ["tandemco", "TandemCo", null, ["business"]],
  ["coatly", "Coatly", null, ["business"]],
  ["hireloop-recruitment", "Hireloop Recruitment", null, ["business"]],
  ["outgrid", "OutGrid", null, ["business"]],
  ["fabra", "Fabra", null, ["business"]],
  ["constaa", "Constaa", null, ["business"]],
  ["consulas", "Consulas", null, ["business"]],
  ["stem-capital", "Stem Capital", null, ["business"]],
  ["semono", "Semono", null, ["business"]],
  ["fieldform", "Fieldform", null, ["business"]],
  ["atvisora", "Atvisora", null, ["business"]],
  ["glacier", "Glacier", null, ["business"]],
  ["pharma-store", "Pharma Store", null, ["business"]],
  ["tessel-blocks", "Tessel Blocks", null, ["saas"]],
  ["dreelio", "Dreelio", null, ["saas"]],
  ["atoks", "Atoks", null, ["saas"]],
  ["artify", "Artify", null, ["ai"]],
  ["avenai", "AvenAI", null, ["ai"]],
  ["noted-receptionist", "Noted Receptionist", null, ["ai"]],
  ["studia-academy", "Studia Academy", null, ["education"]],
  ["glooma", "Glooma", null, ["education"]],
  ["skillgrove", "Skillgrove", null, ["education"]],
  ["kidora", "Kidora", null, ["education"]],
  ["cohestra", "Cohestra", null, ["education"]],
  ["doxane", "Doxane", null, ["education"]],
  ["makeready-pro", "Makeready Pro", null, ["creative"]],
  ["kontra-studio", "Kontra Studio", null, ["creative"]],
  ["sonomo", "SONOMO", null, ["creative"]],
  ["monica-ellis", "Monica Ellis", null, ["creative"]],
  ["nuria", "Nuria", null, ["creative"]],
  ["scarlet", "Scarlet", null, ["landing-page"]],
  ["athos", "Athos", null, ["landing-page"]],
  ["bungee", "Bungee", null, ["landing-page"]],
  ["foliohub", "Foliohub", null, ["landing-page"]],
  ["florivern", "Florivern", null, ["ecommerce"]],
  ["curb-fever", "Curb Fever", null, ["ecommerce"]],
  ["dunkly", "Dunkly", null, ["ecommerce"]],
  ["luxdin", "Luxdin", null, ["restaurant"]],
  ["mardi", "Mardi", null, ["restaurant"]],
  ["slice-town", "Slice Town", null, ["restaurant"]],
  ["aveline-dining", "Aveline Dining", null, ["restaurant"]],
  ["gastst-tte", "Gaststätte", null, ["restaurant"]],
  ["fine-dine", "Fine Dine", null, ["restaurant"]],
  ["aurelo-saving", "Aurelo Saving", null, ["finance"]],
  ["zerion", "Zerion", null, ["finance"]],
  ["cardora-finance", "Cardora Finance", null, ["finance"]],
  ["clario", "Clario", null, ["finance"]],
  ["amrapali", "Amrapali", null, ["finance"]],
  ["cryptor", "Cryptor", null, ["finance"]],
  ["payflux-fintech-saas", "PayFlux Fintech_SaaS", null, ["finance", "saas"]], ["augment", "Augment", null, ["finance"]], ["avvyren", "Avvyren", null, ["finance"]], ["plainrate", "Plainrate", null, ["finance"]],
];

/* Webflow Marketplace listings (verified listing addresses from webflow.com, 2026-11-23). Creator not captured. [slug, name, url, categories, note] */
type W = [string, string, string, string[], string];
const WEBFLOW: W[] = [
  ["wf-portfolio-starter", "Portfolio Starter", "https://webflow.com/templates/html/portfolio-starter-website-template", ["portfolio"], "Free portfolio starter template"],
  ["wf-module", "Module", "https://webflow.com/templates/html/module-saas-website-template", ["saas", "landing-page"], "SaaS landing and support pages for product launches"],
  ["wf-evolevel", "EvoLevel", "https://webflow.com/templates/html/evolevel-saas-website-template", ["saas", "agency"], "SaaS and agency template"],
  ["wf-soft", "Soft", "https://webflow.com/templates/html/soft-technology-website-template", ["saas", "landing-page"], "App and technology landing page"],
  ["wf-stylish", "Stylish", "https://webflow.com/templates/html/stylish-website-template", ["business"], "Small business and creative template"],
  ["wf-incredible", "Incredible", "https://webflow.com/templates/html/incredible-multipurpose-website-template", ["creative"], "Multipurpose template"],
  ["wf-peaceful", "Peaceful", "https://webflow.com/templates/html/peaceful-personal-website-template", ["personal"], "Minimal personal blog template"],
  ["wf-webblocks", "WebBlocks", "https://templates.webflow.com/html/webblocks-creative-website-template", ["creative", "agency"], "Collection of design blocks for tech businesses"],
  ["wf-agencye", "Agencye", "https://templates.webflow.com/html/agencye-website-template", ["agency", "portfolio"], "Portfolio and agency template"],
  ["wf-infolio", "Infolio", "https://webflow.com/templates/html/infolio-agency-website-template", ["agency", "portfolio"], "Minimal agency and portfolio template"],
  ["wf-open", "Open", "https://webflow.com/templates/html/open-agency-website-template", ["agency", "business"], "One-page business or portfolio site"],
];

/* Listings saved by `npm run sync:framer` (real data read from Framer's public pages on the user's own computer). Read once at start. */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
type Synced = { slug: string; name?: string; creator?: string; description?: string; groups: string[]; free?: boolean; price?: number | null; preview?: string; missing?: boolean };
export const SYNC_FILE = path.join(process.cwd(), "data", "framer-refs.json");
const readSynced = (): Synced[] => { try { return Object.values(JSON.parse(readFileSync(SYNC_FILE, "utf8"))) as Synced[]; } catch { return []; } };

/** The groups shown in the gallery. A group with no verified entry stays empty (nothing is invented to fill it). */
export const GROUPS: { key: string; label: string; framer: string }[] = [
  { key: "saas", label: "SaaS", framer: "SaaS" }, { key: "ai", label: "AI", framer: "AI" }, { key: "agency", label: "Agency", framer: "Agency" }, { key: "portfolio", label: "Portfolio", framer: "Portfolio" },
  { key: "business", label: "Business", framer: "Consulting / Business" }, { key: "ecommerce", label: "E-commerce", framer: "Ecommerce" }, { key: "church", label: "Church", framer: "(no Framer category)" },
  { key: "restaurant", label: "Restaurant", framer: "Restaurants" }, { key: "education", label: "Education", framer: "Education" }, { key: "real-estate", label: "Real Estate", framer: "Real Estate" },
  { key: "finance", label: "Finance", framer: "Fintech" }, { key: "creative", label: "Creative", framer: "Creative" }, { key: "personal", label: "Personal websites", framer: "Resume / Portfolio" },
  { key: "landing-page", label: "Landing pages", framer: "Landing Page" }, { key: "health", label: "Health & Fitness", framer: "Health" }, { key: "publishing", label: "Blogs & Publishing", framer: "Publishing" },
  { key: "events", label: "Events & Music", framer: "Events" }, { key: "travel", label: "Hotels & Travel", framer: "Hotels / Travel" },
];
const LABEL = Object.fromEntries(GROUPS.map((g) => [g.key, g.label])) as Record<string, string>;

export type Ref = { source: "framer" | "webflow" | "other"; sourceLabel?: string; preview?: string; /** the listing's own thumbnail address (hotlinked, never stored), for sites that cannot be shown in a frame */ thumb?: string; price?: number | null; slug: string; name: string; creator: string | null; categories: string[]; categoryLabels: string[]; url: string; description: string; tags: string[]; status: string; image: null };
const FRAMER_REFS: Ref[] = LIST.map(([slug, name, creator, cats, note]) => ({
  source: "framer", slug, name, creator, categories: cats, categoryLabels: cats.map((c) => LABEL[c] ?? "Marketing"), url: `https://www.framer.com/marketplace/templates/${slug}/`,
  description: note ? `${note}. See the original listing for the full design.` : cats.length ? `Listed by Framer under ${cats.map((c) => LABEL[c] ?? c).join(" and ")}. Open the original listing to see the design.` : "Open the original listing to see the design.",
  tags: cats.map((c) => LABEL[c] ?? "Marketing"), status: creator ? "Listing, creator and category read from Framer" : "Listing read from Framer's category page; creator not captured", image: null,
}));
const WEBFLOW_HAND: Ref[] = WEBFLOW.map(([slug, name, url, cats, note]) => ({ source: "webflow", slug, name, creator: null, categories: cats, categoryLabels: cats.map((c) => LABEL[c] ?? c), url,
  description: `${note}. See the original listing for the full design.`, tags: cats.map((c) => LABEL[c] ?? c), status: "Listing address read from Webflow; creator not captured", image: null }));
/* Webflow Marketplace listings (data/webflow-refs.json): addresses from Webflow's own sitemap; name, designer, price and live preview read from each
   public listing page on 2026-11-24. Category comes from the listing's own category tags, or its address (e.g. "...-saas-website-template") when that fails. Links and facts only. */
const WEBFLOW_FILE = path.join(process.cwd(), "data", "webflow-refs.json");
const CHURCH_FILE = path.join(process.cwd(), "data", "church-refs.json");
const THEMEFOREST_FILE = path.join(process.cwd(), "data", "themeforest-refs.json");
/* Marketplace listings (ThemeForest) link to a launcher page that only opens in a browser. data/demo-links.json holds the real, public demo address of a
   listing (slug -> address); it replaces the launcher as the reference's live demo. New ones are saved here when a person gives the address while copying. */
const DEMO_FILE = path.join(process.cwd(), "data", "demo-links.json");
const readDemoLinks = (): Record<string, string> => { try { const j = JSON.parse(readFileSync(DEMO_FILE, "utf8")); return j && typeof j === "object" ? j : {}; } catch { return {}; } };
export function saveDemoLink(slug: string, url: string) { const l = readDemoLinks(); l[slug] = url; writeFileSync(DEMO_FILE, JSON.stringify(l, null, 2) + "\n"); cache = null; }
type WebflowRow = { slug: string; name: string; url: string; preview: string | null; image?: string | null; creator: string | null; price: number | null; groups: string[] };
type ChurchRow = { slug: string; name: string; url: string; preview?: string; thumb?: string; creator: string | null; source: "webflow" | "other"; sourceLabel: string; note: string };
type ThemeForestRow = { slug: string; name: string; url: string; preview?: string; image?: string; creator: string | null; price: number | null; groups: string[] };
function readWebflowSynced(): Ref[] {
  let rows: WebflowRow[] = []; try { rows = JSON.parse(readFileSync(WEBFLOW_FILE, "utf8")); } catch { /* no Webflow file */ }
  const hand = new Set(WEBFLOW_HAND.map((r) => r.url));
  // Church comes from the checked church list (data/church-refs.json) or a listing address that says "church"; "religion" alone also covers mosque and temple templates
  let church = new Set<string>(); try { church = new Set((JSON.parse(readFileSync(CHURCH_FILE, "utf8")) as { url: string }[]).map((c) => c.url.replace(/\/$/, ""))); } catch { /* none */ }
  return rows.filter((x) => !hand.has(x.url)).map((x) => ({ ...x, groups: [...(church.has(x.url.replace(/\/$/, "")) || /church/.test(x.slug) ? ["church"] : []), ...x.groups.filter((g) => g !== "church")] })).map((x) => ({ source: "webflow" as const, slug: `wf-${x.slug}`.slice(0, 80), name: x.name, creator: x.creator, categories: x.groups, categoryLabels: x.groups.map((c) => LABEL[c] ?? c),
    url: x.url, preview: x.preview ?? undefined, thumb: x.image ?? undefined, price: x.price, tags: x.groups.map((c) => LABEL[c] ?? c), image: null, status: "Read from Webflow's public listing page",
    description: x.groups.length ? `Listed on the Webflow Marketplace as a ${x.groups.map((c) => LABEL[c] ?? c).join(" and ")} template. Open the original listing to see the full design.` : "Webflow Marketplace template. Open the original listing to see the full design." }));
}
/* Church listings (data/church-refs.json): church website templates from Webflow, ThemeForest, Wix and others, plus church websites
   featured on design-award galleries (Awwwards, CSS Design Awards, Siteinspire and others). Read from public pages on 2026-11-24. Links and facts only. */
function readChurchSynced(webflowRefs: Ref[]): Ref[] {
  let rows: ChurchRow[] = []; try { rows = JSON.parse(readFileSync(CHURCH_FILE, "utf8")); } catch { /* no church file */ }
  const inWebflow = new Set(webflowRefs.map((r) => r.url.replace(/\/$/, "")));
  return rows.filter((x) => !inWebflow.has(x.url.replace(/\/$/, ""))).map((x) => ({ source: x.source, sourceLabel: x.sourceLabel, slug: x.slug, name: x.name, creator: x.creator, categories: ["church"], categoryLabels: ["Church"], url: x.url, preview: x.preview, thumb: x.thumb,
    description: `${x.note}. Open the original listing to see the full design.`, tags: ["Church"], status: `Listing read from ${x.sourceLabel}`, image: null }));
}
/* ThemeForest listings (data/themeforest-refs.json): read from Envato's public category pages on 2026-11-24. Category comes from the listing's own
   ThemeForest topic. Links and facts only; a price the research run flagged as a likely misread was left out rather than guessed. */
function readThemeForestSynced(exclude: Set<string>): Ref[] {
  let rows: ThemeForestRow[] = []; try { rows = JSON.parse(readFileSync(THEMEFOREST_FILE, "utf8")); } catch { /* no ThemeForest file */ }
  return rows.filter((x) => !exclude.has(x.url.replace(/\/$/, ""))).map((x) => ({ source: "other" as const, sourceLabel: "ThemeForest", slug: x.slug, name: x.name, creator: x.creator, categories: x.groups, categoryLabels: x.groups.map((c) => LABEL[c] ?? c),
    url: x.url, preview: x.preview, thumb: x.image, price: x.price, tags: x.groups.map((c) => LABEL[c] ?? c), image: null, status: "Read from ThemeForest's public listing page",
    description: x.groups.length ? `Listed on ThemeForest as a ${x.groups.map((c) => LABEL[c] ?? c).join(" and ")} template. Open the original listing to see the full design.` : "ThemeForest template. Open the original listing to see the full design." }));
}
/** All references: the verified list plus everything the Framer, Webflow, church and ThemeForest syncs have saved. Re-read whenever any of those files change, so new designs appear without a restart. */
let cache: { at: number; list: Ref[] } | null = null;
const mtime = (f: string) => { try { return statSync(f).mtimeMs; } catch { return 0; } };
export function allRefs(): Ref[] {
  const m = mtime(SYNC_FILE) + mtime(WEBFLOW_FILE) + mtime(CHURCH_FILE) + mtime(THEMEFOREST_FILE) + mtime(DEMO_FILE);
  if (cache && cache.at === m) return cache.list;
  const list = (() => {
  const byslug = new Map(FRAMER_REFS.map((r) => [r.slug, r]));
  for (const x of readSynced()) {
    if (!x.name || x.missing) continue; const old = byslug.get(x.slug); const cats = [...new Set([...(old?.categories ?? []), ...x.groups])];
    byslug.set(x.slug, { source: "framer", slug: x.slug, name: x.name, creator: x.creator ?? old?.creator ?? null, categories: cats, categoryLabels: cats.map((c) => LABEL[c] ?? c),
      url: `https://www.framer.com/marketplace/templates/${x.slug}/`, description: x.description || old?.description || "Open the original listing to see the design.", tags: cats.map((c) => LABEL[c] ?? c),
      status: "Read from Framer's public listing page", image: null, preview: x.preview, price: x.price ?? null });
  }
  const webflowRefs = [...WEBFLOW_HAND, ...readWebflowSynced()];
  const churchRefs = readChurchSynced(webflowRefs);
  const seen = new Set([...webflowRefs, ...churchRefs].map((r) => r.url.replace(/\/$/, "")));
  const links = readDemoLinks();
  return [...byslug.values(), ...webflowRefs, ...churchRefs, ...readThemeForestSynced(seen)].map((r) => (links[r.slug] ? { ...r, preview: links[r.slug] } : r));
  })();
  cache = { at: m, list }; return list;
}
export const findRef = (slug: string) => allRefs().find((r) => r.slug === slug) ?? null;
export function searchRefs(p: { q: string; category: string; source?: string }) {
  const q = p.q.toLowerCase().split(/\s+/).filter(Boolean);
  const REFS = allRefs(); const pool = p.source ? REFS.filter((r) => r.source === p.source) : REFS;
  const items = pool.filter((r) => (!p.category || r.categories.includes(p.category)) && q.every((w) => `${r.name} ${r.creator ?? ""} ${r.tags.join(" ")}`.toLowerCase().includes(w)));
  const counts: Record<string, number> = {}; for (const g of GROUPS) counts[g.key] = pool.filter((r) => r.categories.includes(g.key)).length;
  return { items, total: items.length, all: pool.length, sources: { framer: REFS.filter((r) => r.source === "framer").length, webflow: REFS.filter((r) => r.source === "webflow").length, other: REFS.filter((r) => r.source === "other").length }, groups: GROUPS.map((g) => ({ ...g, count: counts[g.key] })) };
}
