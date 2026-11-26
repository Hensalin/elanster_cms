import test from "node:test";
import assert from "node:assert/strict";
import { brandCheck, contrastIssues, enforceBrand, parseColor, contrastRatio } from "../src/lib/brand";
import type { DraftFile } from "../src/db/schema";

const css = (content: string): DraftFile => ({ path: "css/style.css", content });

test("reads colours and contrast", () => {
  const black = parseColor("#000")!; const white = parseColor("rgb(255,255,255)")!;
  assert.equal(Math.round(contrastRatio(black, white)), 21);
  assert.equal(parseColor("not-a-colour"), null);
});

test("finds dark text on a dark background", () => {
  const issues = contrastIssues([css(`.nav { color: #101010; background-color: #121212; } .ok { color: #fff; background: #111; }`)]);
  assert.equal(issues.length, 1);
  assert.match(issues[0].selector, /\.nav/);
});

test("makes the client's colour the main accent and uses named variables", () => {
  const files = [css(`:root{--primary:#00ff00;--accent:#ff0000} .btn{background:#ff0000;color:#fff}`)];
  const r = enforceBrand(files, "#123456");
  const out = r.files[0].content;
  assert.match(out, /#123456/);
  assert.doesNotMatch(out, /#ff0000/);
  assert.equal(brandCheck(r.files, "#123456").status, "ok");
});

test("reports a brand colour that is not used", () => {
  const b = brandCheck([css(`.x{color:#fff;background:#222}`)], "#abcdef");
  assert.equal(b.status, "fail");
});
