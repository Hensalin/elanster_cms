import { test } from "node:test";
import assert from "node:assert/strict";
import { KIT, KIT_IDS, buildKit, kitCatalog, pickKit } from "../src/lib/motionkit";
import { checkFiles } from "../src/lib/aisite";
import { evalInSite } from "../src/lib/rendercheck";

test("kit: picks are validated, files pass the site's own rules, nothing unsafe", () => {
  assert.deepEqual(pickKit(["stepper", "nope", "TABS", "tabs"]).map((m) => m.id), ["stepper", "tabs"]);
  assert.deepEqual(pickKit("tabs"), []);
  assert.equal(buildKit([]).files.length, 0);
  const k = buildKit(KIT);
  const ok = checkFiles([{ path: "index.html", content: "<!doctype html><title>x</title>" }, ...k.files]);
  assert.ok(ok.ok, ok.ok ? "" : ok.error);
  for (const f of k.files) assert.ok(!/eval\s*\(|new Function|document\.write|innerHTML/.test(f.content), `${f.path} has unsafe code`);
  assert.ok(k.files[0].content.indexOf("classList.add('js')") > k.files[0].content.indexOf("stepper()"), "the js class is added only after every module started");
  assert.match(kitCatalog(), /stepper: a sticky list of steps/);
  assert.match(k.doc, /Sample data/);
  assert.ok(KIT_IDS.length >= 8);
});

const SCENARIO = `(async function(){var out={},sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})},$=function(s){return document.querySelector(s)};
out.js=document.documentElement.classList.contains('js');
out.rvEarly=$('#rv').classList.contains('is-in');out.barEarly=$('#bar').style.getPropertyValue('--w');
var tabs=document.querySelectorAll('[role=tab]');out.tab0=tabs[0].getAttribute('aria-selected');out.p2hiddenStart=$('#p2').hidden;
tabs[1].click();out.tab1=tabs[1].getAttribute('aria-selected');out.p1hidden=$('#p1').hidden;out.p2hidden=$('#p2').hidden;
tabs[1].dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));out.afterArrow=tabs[0].getAttribute('aria-selected');
$('[data-filter=team]').click();out.hiddenRows=document.querySelectorAll('[data-filter-item][hidden]').length;$('[data-filter=all]').click();out.hiddenAll=document.querySelectorAll('[data-filter-item][hidden]').length;
out.tracks=document.querySelectorAll('.marquee-track').length;
window.scrollTo(0,400);await sleep(300);out.scrolled=$('[data-header]').classList.contains('is-scrolled');
$('#rv').scrollIntoView({block:'center'});await sleep(600);out.rvLate=$('#rv').classList.contains('is-in');
$('[data-step-panel="3"]').scrollIntoView({block:'center'});await sleep(700);out.step=$('[data-stepper]').getAttribute('data-active');out.navStep=$('.ui-stepper-nav li.is-active a').getAttribute('data-step');out.prog=$('[data-stepper]').style.getPropertyValue('--step-progress');
$('#cnt').scrollIntoView({block:'center'});await sleep(1800);out.count=$('#cnt').textContent;out.barLate=$('#bar').style.getPropertyValue('--w');
return out;})()`;

test("kit in a real browser: reveal, stepper, tabs, filter, counters, bars, marquee, header", async (t) => {
  const k = buildKit(KIT);
  const rows = ["customers", "team", "customers team"].map((tags, i) => `<li class="ui-row" data-filter-item="requests" data-tags="${tags}"><b>${i}</b><span>Row ${i}</span></li>`).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>kit</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/kit.css"></head><body style="margin:0">
<header data-header style="position:sticky;top:0;height:50px">h</header>
<div style="height:200px">top</div>
<div data-tabs><div role="tablist"><button role="tab" id="t1" aria-controls="p1" aria-selected="true">One</button><button role="tab" id="t2" aria-controls="p2" aria-selected="false">Two</button></div><div role="tabpanel" id="p1" aria-labelledby="t1">first</div><div role="tabpanel" id="p2" aria-labelledby="t2">second</div></div>
<div data-filter-group="requests"><button data-filter="all" aria-pressed="true">All</button><button data-filter="team" aria-pressed="false">Team</button></div><ul>${rows}</ul>
<div data-marquee><div class="marquee-track"><span>a</span><span>b</span></div></div>
<div style="height:1600px">gap</div>
<p id="rv" data-reveal="rise">revealed</p>
<div style="height:1200px">gap</div>
<section class="ui-stepper" data-stepper><ol class="ui-stepper-nav"><li><a href="#s1" data-step="1">A</a></li><li><a href="#s2" data-step="2">B</a></li><li><a href="#s3" data-step="3">C</a></li></ol><div class="ui-stepper-panels"><article id="s1" data-step-panel="1">one</article><article id="s2" data-step-panel="2">two</article><article id="s3" data-step-panel="3">three</article></div></section>
<div style="height:900px">gap</div>
<p id="cnt" data-count>1,280</p><div class="ui-bar"><span id="bar" class="ui-bar-fill" style="--w:68%" data-bar="68">68%</span></div><div style="height:900px">end</div>
<script src="js/kit.js"></script></body></html>`;
  const r = await evalInSite([{ path: "index.html", content: html }, ...k.files], SCENARIO, { width: 1280, height: 800 });
  if (!r.available) return t.skip("no Chrome or Edge on this machine");
  assert.ok(!r.error, r.error);
  const o = r.value as Record<string, string | number | boolean>;
  assert.equal(o.js, true, "the js class is added");
  assert.equal(o.rvEarly, false, "a reveal waits until it is seen"); assert.equal(o.rvLate, true, "and runs when it is seen");
  assert.equal(o.tab0, "true"); assert.equal(o.p2hiddenStart, true); assert.equal(o.tab1, "true"); assert.equal(o.p1hidden, true); assert.equal(o.p2hidden, false); assert.equal(o.afterArrow, "true", "arrow keys move between tabs");
  assert.equal(o.hiddenRows, 1, "the Team chip hides the one row without that tag"); assert.equal(o.hiddenAll, 0, "All shows everything again");
  assert.equal(o.tracks, 2, "the marquee repeats its items once");
  assert.equal(o.scrolled, true, "the header reacts to scrolling");
  assert.equal(o.step, "3", "the stepper follows the scroll"); assert.equal(o.navStep, "3"); assert.equal(o.prog, "1.000");
  assert.equal(o.count, "1,280", "the counter ends on its own text"); assert.equal(o.barEarly, "0%"); assert.equal(o.barLate, "68%", "the bar fills once seen");
});

test("catalogue: Chart.js and Splitting download as local files with the expected paths", async (t) => {
  const { pickLibs, vendorLibs, vendorTags, LIBS } = await import("../src/lib/techcatalog");
  assert.ok(LIBS.every((l) => /^(MIT|GreenSock)/.test(l.license)), "every library lists its licence");
  const picked = pickLibs(["chartjs", "splitting", "nope"]);
  assert.deepEqual(picked.map((l) => l.id), ["chartjs", "splitting"]);
  const v = await vendorLibs(picked);
  if (v.notes.length) return t.skip(`offline: ${v.notes[0]}`);
  assert.deepEqual(v.files.map((f) => f.path).sort(), ["css/vendor/splitting.css", "js/vendor/chart.umd.js", "js/vendor/splitting.min.js"]);
  assert.ok(v.files.every((f) => f.content.length > 500));
  const tags = vendorTags(v.files);
  assert.match(tags.head, /splitting\.css/); assert.match(tags.body, /chart\.umd\.js/);
});

test("kit: text scramble exists and the metal art takes theme colours", async () => {
  const { buildKit, pickKit } = await import("../src/lib/motionkit");
  const k = buildKit(pickKit(["scramble", "art"]));
  const js = k.files.find((f) => f.path === "js/kit.js")!.content;
  assert.match(js, /function scramble\(\)/);
  assert.match(js, /scramble\(\);art\(\)|art\(\);scramble\(\)/);
  assert.match(js, /--art-light/);
  assert.match(k.doc, /data-scramble/);
  assert.match(k.doc, /--art-mid/);
});
