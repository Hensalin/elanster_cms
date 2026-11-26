import { test } from "node:test";
import assert from "node:assert/strict";
import { KIT, buildKit } from "../src/lib/motionkit";
import { checkFiles } from "../src/lib/aisite";
import { evalInSite } from "../src/lib/rendercheck";

const BOT = "Revenue fell in March because two large renewals moved into April.";
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>kit2</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/kit.css"></head><body style="margin:0">
<header class="ui-frame"><div data-menu><button type="button" data-menu-button aria-expanded="false">Solutions</button><div data-menu-panel><a href="index.html">One</a><a href="index.html">Two</a></div></div></header>
<div style="height:700px">top</div>
<div class="ui-art-box" style="height:260px"><canvas data-art="metal" id="art"></canvas></div>
<div style="height:600px">gap</div>
<section class="ui-stepper" data-stepper><ol class="ui-stepper-nav"><li><a href="#a" data-step="1">One</a></li><li><a href="#b" data-step="2">Two</a></li></ol><div class="ui-stepper-panels">
<article id="a" data-step-panel="1"><div class="ui-chat" id="chat" data-typing><p data-type="user">Why did the numbers drop?</p><p data-type="bot">${BOT}</p></div></article>
<article id="b" data-step-panel="2"><div id="flow" data-flow style="display:flex;gap:10px;align-items:center"><div data-flow-node>Trigger</div><svg width="40" height="20"><path data-flow-line d="M0 10H40"/></svg><div data-flow-node class="is-core">Action</div><svg width="40" height="20"><path data-flow-line d="M0 10H40"/></svg><div data-flow-node>Done</div></div></article>
</div></section>
<div style="height:900px">gap</div>
<span id="sp" data-spark="3,5,4,8,7,10"></span>
<div id="dots" data-dots="86" data-dots-count="24">86%</div>
<div data-orbit id="orb"><span><b>A</b></span><span><b>B</b></span><span><b>C</b></span><span><b>D</b></span></div>
<div data-tabs data-ruler id="rt"><div role="tablist"><button role="tab" id="r1" aria-controls="q1" aria-selected="true">M&amp;A</button><button role="tab" id="r2" aria-controls="q2" aria-selected="false">Banking</button><button role="tab" id="r3" aria-controls="q3" aria-selected="false">Law</button></div><div role="tabpanel" id="q1" aria-labelledby="r1">a</div><div role="tabpanel" id="q2" aria-labelledby="r2">b</div><div role="tabpanel" id="q3" aria-labelledby="r3">c</div></div>
<div style="height:600px">end</div>
<script src="js/kit.js"></script></body></html>`;

const SCENARIO = `(async function(){var out={},sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})},$=function(s){return document.querySelector(s)};
out.js=document.documentElement.classList.contains('js');
// menu
var mb=$('[data-menu-button]'),mp=$('[data-menu-panel]');out.menuClosed=mp.hidden&&mb.getAttribute('aria-expanded')==='false';
mb.click();out.menuOpen=!mp.hidden&&mb.getAttribute('aria-expanded')==='true';
$('[data-menu]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));out.menuEsc=mp.hidden;
mb.click();document.body.click();out.menuOutside=mp.hidden;
// art
$('#art').scrollIntoView({block:'center'});await sleep(600);
var cv=$('#art'),px=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,mn=255,mx=0;for(var i=0;i<px.length;i+=4*97){var v=px[i];if(v<mn)mn=v;if(v>mx)mx=v;}out.artSize=cv.width>100&&cv.height>100;out.artSpread=mx-mn;
var snap1=cv.toDataURL();await sleep(700);out.artMoves=snap1!==cv.toDataURL();
// typing (inside step 1)
$('#chat').scrollIntoView({block:'center'});await sleep(250);
out.typeStartBotHidden=$('[data-type=bot]').hidden;await sleep(700);
var bot=$('[data-type=bot]');out.typeMid=bot.hidden?-1:bot.textContent.length;await sleep(2600);out.typeEnd=bot.textContent;
// flow (inside step 2): scroll there; the step becomes active, the flow plays
$('#flow').scrollIntoView({block:'center'});await sleep(500);var nodes=[].slice.call(document.querySelectorAll('[data-flow-node]'));out.flowEarly=nodes.filter(function(n){return n.classList.contains('is-on')}).length;
await sleep(2300);out.flowLate=nodes.filter(function(n){return n.classList.contains('is-on')}).length;out.flowLive=document.querySelectorAll('[data-flow-line].is-live').length;
// spark, dots, orbit
$('#sp').scrollIntoView({block:'center'});await sleep(1800);var pl=$('#sp polyline');out.sparkPoints=pl?pl.getAttribute('points').split(' ').length:0;out.sparkOffset=pl?pl.style.strokeDashoffset:'none';
out.dotsCells=document.querySelectorAll('#dots .kit-dot').length;out.dotsOn=document.querySelectorAll('#dots .kit-dot.is-on').length;out.dotsLabel=$('#dots').getAttribute('aria-label');
var kids=[].slice.call($('#orb').children);out.orbitIdx=kids.map(function(k){return k.style.getPropertyValue('--i')}).join(',');out.orbitN=kids[0].style.getPropertyValue('--n');
// ruler tabs
var ind=$('#rt .kit-ruler-ind');out.rulerExists=!!ind;var x0=parseFloat(ind.style.left);$('#r3').click();await sleep(100);var x1=parseFloat(ind.style.left);out.rulerMoved=x1>x0+20;out.rulerPanels=[].slice.call(document.querySelectorAll('#rt [role=tabpanel]')).filter(function(p){return !p.hidden}).length;
return out;})()`;

test("kit blocks: the generated files stay within the site's rules", () => {
  const k = buildKit(KIT);
  const ok = checkFiles([{ path: "index.html", content: "<!doctype html><title>x</title>" }, ...k.files]);
  assert.ok(ok.ok, ok.ok ? "" : ok.error);
  for (const f of k.files) assert.ok(!/eval\s*\(|new Function|document\.write|innerHTML/.test(f.content), `${f.path} has unsafe code`);
  assert.ok(KIT.length >= 17);
  for (const id of ["typing", "flow", "spark", "dots", "orbit", "ruler", "menu", "art"]) assert.ok(k.doc.includes(`- ${id}:`), `${id} is documented for the AI`);
  assert.ok(k.files[0].content.indexOf("tabs()") < k.files[0].content.indexOf("ruler()"), "ruler runs after tabs");
});

test("kit blocks in a real browser: typing, flow, spark, dots, orbit, ruler tabs, menu, art", async (t) => {
  const k = buildKit(KIT);
  const r = await evalInSite([{ path: "index.html", content: html }, ...k.files], SCENARIO, { width: 1280, height: 800, timeoutMs: 90_000 });
  if (!r.available) return t.skip("no Chrome or Edge on this machine");
  assert.ok(!r.error, r.error);
  const o = r.value as Record<string, string | number | boolean>;
  assert.equal(o.js, true, "the kit started");
  assert.equal(o.menuClosed, true); assert.equal(o.menuOpen, true, "the menu opens"); assert.equal(o.menuEsc, true, "Escape closes it"); assert.equal(o.menuOutside, true, "a click outside closes it");
  assert.equal(o.artSize, true); assert.ok(Number(o.artSpread) > 40, `the art is drawn, not blank (spread ${o.artSpread})`); assert.equal(o.artMoves, true, "the art animates");
  assert.equal(o.typeStartBotHidden, true, "the answer is not shown before it is typed");
  assert.ok(Number(o.typeMid) > 0 && Number(o.typeMid) < BOT.length, `the answer is typed part way (${o.typeMid} of ${BOT.length})`);
  assert.equal(o.typeEnd, BOT, "and ends on its own full text");
  assert.ok(Number(o.flowEarly) >= 1 && Number(o.flowEarly) < 3, `the flow starts with some nodes (${o.flowEarly})`); assert.equal(o.flowLate, 3, "and lights every node in turn"); assert.ok(Number(o.flowLive) >= 1, "with a moving line");
  assert.equal(o.sparkPoints, 6, "the sparkline has its six points"); assert.equal(o.sparkOffset, "0px".replace("px", ""), "and has drawn itself");
  assert.equal(o.dotsCells, 24); assert.equal(o.dotsOn, 21, "86% of 24 dots are filled"); assert.equal(o.dotsLabel, "86%");
  assert.equal(o.orbitIdx, "0,1,2,3"); assert.equal(o.orbitN, "4");
  assert.equal(o.rulerExists, true); assert.equal(o.rulerMoved, true, "the ruler marker slides to the chosen tab"); assert.equal(o.rulerPanels, 1);
});
