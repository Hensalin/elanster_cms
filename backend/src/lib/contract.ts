import type { z } from "zod";
import type { briefSchema } from "./aibrief";
import { siteTypeOf } from "./prompts";

/* The structured handover between the stages. The plan stage fills in what only a model can judge (assumptions, what was observed on the reference, the output
   type); this file adds, in code, what must never depend on a model: the client's confirmed facts with their source, the assets, the allowed files. Later stages
   (foundation, pages, reviewer) receive this JSON instead of a sentence saying research was done, so each one works from the same agreed data. */

type Brief = z.infer<typeof briefSchema>;
export type OutputType = "marketing_website" | "interactive_frontend_prototype" | "web_application";
export type Fact = { fact: string; source: string };
export type Contract = {
  business: { type: string; name: string; audience: string[]; goals: string[]; confirmed_facts: Fact[]; assumptions: string[]; missing_information: string[] };
  reference: { name: string; url: string; fidelity: string; observed_sections: string[]; design_facts: string; design_direction: string; responsive_behaviour: string[]; interactions: string[]; unavailable_information: string[] };
  content: { pages: { file: string; name: string; purpose: string; sections: string[] }[]; source_urls: string[] };
  assets: { path: string; about: string }[];
  technical_requirements: { output_type: OutputType; allowed_files: string[]; backend_required: boolean; integrations_not_configured: string[]; project: "new" | "existing" };
};
export type PlanExtras = { output_type?: string; backend_required?: boolean; integrations?: string[]; assumptions?: string[]; missing?: string[]; design?: string; reference?: { observed_sections?: string[]; responsive_behaviour?: string[]; interactions?: string[]; unavailable_information?: string[] } };

const arr = (v: unknown, n = 12): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim().slice(0, 200)).slice(0, n) : []);
const OUTPUTS: OutputType[] = ["marketing_website", "interactive_frontend_prototype", "web_application"];

export function buildContract(o: {
  brief: Brief; refName: string; refUrl?: string; facts?: string; hasCover: boolean; plan: PlanExtras;
  pages: { file: string; name: string; purpose: string; sections: string[] }[]; assets: { path: string; about: string }[]; existingText?: string; existingUrl?: string;
}): Contract {
  const b = o.brief; const p = o.plan; const unavailable = arr(p.reference?.unavailable_information);
  if (!o.facts?.trim()) unavailable.push("The reference's design facts could not be read; the design follows the picture and the name.");
  if (!o.hasCover) unavailable.push("The reference's cover picture was not available.");
  const confirmed: Fact[] = [];
  const add = (label: string, v: unknown) => { const t = typeof v === "string" ? v.trim() : ""; if (t) confirmed.push({ fact: `${label}: ${t.slice(0, 300)}`, source: "customer brief" }); };
  add("Name", b.name); add("Kind of business", b.kind); add("About", b.about); add("What they offer", b.services); add("Address", b.address); add("Phone", b.phone); add("Email", b.email);
  add("WhatsApp", b.whatsapp); add("Social", b.social); add("What is different", b.different); add("Limits", b.limits); add("Worries of first-time visitors", b.pains); add("Notes", b.notes);
  for (const f of b.features ?? []) add("Feature", f);
  if (o.existingText?.trim()) confirmed.push({ fact: `Existing website text was supplied (${o.existingText.trim().length} characters); only facts found in it may be used.`, source: o.existingUrl || "the customer's existing website" });
  const out = (OUTPUTS as string[]).includes(String(p.output_type)) ? (p.output_type as OutputType) : "marketing_website";
  return {
    business: { type: siteTypeOf(b.kind).id, name: b.name, audience: b.audience ? [b.audience] : [], goals: b.goals ?? [], confirmed_facts: confirmed, assumptions: arr(p.assumptions), missing_information: arr(p.missing, 8) },
    reference: { name: o.refName, url: o.refUrl ?? "", fidelity: b.fidelity ?? "close", observed_sections: arr(p.reference?.observed_sections, 20), design_facts: (o.facts ?? "").slice(0, 2500), design_direction: String(p.design ?? "").slice(0, 1500), responsive_behaviour: arr(p.reference?.responsive_behaviour), interactions: arr(p.reference?.interactions), unavailable_information: unavailable },
    content: { pages: o.pages, source_urls: o.existingUrl ? [o.existingUrl] : [] },
    assets: o.assets,
    technical_requirements: { output_type: out, allowed_files: ["html", "css", "js", "svg", "json", "txt", "webmanifest", "images (png, jpg, webp)"], backend_required: !!p.backend_required || out === "web_application", integrations_not_configured: arr(p.integrations), project: "new" },
  };
}

export const contractText = (c: Contract) => JSON.stringify(c, null, 1);
