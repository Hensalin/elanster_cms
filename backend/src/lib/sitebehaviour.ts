import type { DraftFile } from "@/db/schema";
import { htmlPages } from "./pagemanager";
import { evalInSite } from "./rendercheck";
import type { Check } from "./sitecheck";

/* Does the BUILT site behave? The motion kit is tested on its own; this tests the pages the AI wrote with it. On every page that uses the kit's data attributes it opens the page in a
   real browser and uses it: clicks every tab and checks that exactly that panel shows, scrolls to every step and checks that the step list follows, clicks every filter chip, and
   collects script errors raised on the way. A page whose tabs do nothing, or whose steps never change, is exactly the "looks right, does nothing" fault AI-written pages have. */

const SCENARIO = `(async function(){var out={tabs:[],steps:[],filters:[],errors:[]},sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
window.addEventListener('error',function(e){out.errors.push(String(e.message||e))});
document.querySelectorAll('[data-tabs]').forEach(function(root){var btns=[].slice.call(root.querySelectorAll('[role="tab"]')),panels=[].slice.call(root.querySelectorAll('[role="tabpanel"]')),ok=btns.length>0&&btns.length===panels.length;btns.forEach(function(b,i){b.click();var sel=b.getAttribute('aria-selected')==='true',shown=panels.filter(function(p){return !p.hidden;});if(!sel||shown.length!==1||panels[i].hidden)ok=false;});out.tabs.push({tabs:btns.length,panels:panels.length,ok:ok});});
var roots=[].slice.call(document.querySelectorAll('[data-stepper]'));
for(var r=0;r<roots.length;r++){var root=roots[r],ps=[].slice.call(root.querySelectorAll('[data-step-panel]')),ok=ps.length>1;for(var i=0;i<ps.length;i++){ps[i].scrollIntoView({block:'center'});await sleep(500);if(root.getAttribute('data-active')!==String(ps[i].getAttribute('data-step-panel')))ok=false;}out.steps.push({panels:ps.length,ok:ok});}
document.querySelectorAll('[data-filter-group]').forEach(function(root){var chips=[].slice.call(root.querySelectorAll('[data-filter]')),ok=chips.length>1;chips.forEach(function(c){c.click();if(c.getAttribute('aria-pressed')!=='true')ok=false;});if(chips[0])chips[0].click();out.filters.push({chips:chips.length,ok:ok});});
return out;})()`;

type Res = { tabs: { tabs: number; panels: number; ok: boolean }[]; steps: { panels: number; ok: boolean }[]; filters: { chips: number; ok: boolean }[]; errors: string[] };

export async function behaviourChecks(files: DraftFile[]): Promise<{ available: boolean; checks: Check[]; ran: string[] }> {
  const pages = htmlPages(files).filter((f) => /data-(tabs|stepper|filter-group)/.test(f.content));
  if (!pages.length) return { available: true, checks: [], ran: [] };
  const checks: Check[] = []; const ran: string[] = [];
  const bad = { tabs: [] as string[], steps: [] as string[], filters: [] as string[], errors: [] as string[] }; const seen = { tabs: 0, steps: 0, filters: 0 };
  for (const p of pages) {
    const r = await evalInSite(files, SCENARIO, { page: p.path, width: 1280, height: 800, timeoutMs: 60_000 });
    if (!r.available) return { available: false, checks: [], ran: [] };
    if (r.error || !r.value) { bad.errors.push(`${p.path}: ${r.error ?? "no answer from the page"}`); continue; }
    const v = r.value as Res;
    v.tabs.forEach((t, i) => { seen.tabs++; if (!t.ok) bad.tabs.push(`${p.path} tab set ${i + 1} (${t.tabs} tabs, ${t.panels} panels)`); });
    v.steps.forEach((s, i) => { seen.steps++; if (!s.ok) bad.steps.push(`${p.path} step list ${i + 1} (${s.panels} steps)`); });
    v.filters.forEach((f, i) => { seen.filters++; if (!f.ok) bad.filters.push(`${p.path} filter ${i + 1}`); });
    for (const e of v.errors.slice(0, 3)) bad.errors.push(`${p.path}: ${e}`);
  }
  const add = (id: string, label: string, n: number, problems: string[], ok: string, fail: string) => { if (!n) return; ran.push(label.toLowerCase()); checks.push({ id: `behave-${id}`, group: "Rendered", status: problems.length ? "fail" : "ok", label, detail: problems.length ? `${fail} ${problems.slice(0, 3).join("; ")}.` : ok }); };
  add("tabs", "Tabs switch", seen.tabs, bad.tabs, `Every tab set shows exactly the panel of the tab that was clicked (${seen.tabs} checked).`, "A tab did not show its own panel alone:");
  add("steps", "Steps follow the scroll", seen.steps, bad.steps, `Every step list followed the scroll to each step (${seen.steps} checked).`, "The step list did not follow the scroll:");
  add("filters", "Filters respond", seen.filters, bad.filters, `Every filter chip reacted to a click (${seen.filters} checked).`, "A filter chip did not react:");
  checks.push({ id: "behave-errors", group: "Rendered", status: bad.errors.length ? "fail" : "ok", label: "No script errors while using the page", detail: bad.errors.length ? `Script errors while clicking and scrolling: ${bad.errors.slice(0, 3).join("; ")}.` : "No script errors appeared while the tabs, steps and filters were used." });
  ran.push("script errors while using the page");
  return { available: true, checks, ran };
}
