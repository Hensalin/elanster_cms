import test from "node:test";
import assert from "node:assert/strict";
import { bindContacts, contactCheck, strayContacts } from "../src/lib/contactbind";
import type { DraftFile } from "../src/db/schema";

const brief = {
  phone: "+1 555 010 2000",
  email: "hello@grace.church",
  whatsapp: "+1 555 010 2001",
  address: "12 Main St, Springfield",
  social: "https://facebook.com/gracechurch\nhttps://instagram.com/gracechurch",
};

const page = (body: string, head = ""): DraftFile => ({
  path: "index.html",
  content: `<!doctype html><html lang="en"><head>${head}</head><body>${body}</body></html>`,
});

test("binds the reference's phone, email, WhatsApp, map and form to the client", () => {
  const files = [page(`
    <a href="tel:123456789">123 456 789</a>
    <a href="mailto:info@domainname.com">info@domainname.com</a>
    <a href="https://facebook.com/template"><svg></svg></a>
    <a href="https://twitter.com/template">Twitter</a>
    <a href="https://wa.me/441234">WhatsApp</a>
    <iframe src="https://www.google.com/maps/embed?pb=template"></iframe>
    <form action="#"><input name="name"><button>Send</button></form>
    <p>Call 123 456 789 or email info@domainname.com</p>`)];
  const r = bindContacts(files, brief);
  const html = r.files[0].content;
  assert.match(html, /tel:\+15550102000/);
  assert.match(html, /mailto:hello@grace\.church/);
  assert.match(html, /https:\/\/facebook\.com\/gracechurch/);
  assert.doesNotMatch(html, /twitter\.com/);
  assert.doesNotMatch(html, />Twitter</);
  assert.match(html, /https:\/\/wa\.me\/15550102001/);
  assert.match(html, /https:\/\/www\.google\.com\/maps\/search\/\?api=1&(?:amp;)?query=/);
  assert.match(html, /action="mailto:hello@grace\.church"/);
  assert.match(html, /method="post"/);
  assert.match(html, /name="subject"/);
  assert.doesNotMatch(html, /info@domainname\.com/);
  assert.doesNotMatch(html, /123 456 789/);
  assert.ok(r.changed >= 6);
  assert.equal(strayContacts(r.files, brief).length, 0);
  assert.equal(contactCheck(r.files, brief).status, "ok");
});

test("removes a social icon the client did not give", () => {
  const r = bindContacts([page(`<a href="https://instagram.com/template" aria-label="Instagram"><svg></svg></a>`)], { ...brief, social: "" });
  assert.doesNotMatch(r.files[0].content, /instagram\.com/);
  assert.doesNotMatch(r.files[0].content, /<svg/);
});

test("rewrites structured data and leaves malformed JSON alone", () => {
  const head = `<script type="application/ld+json">{"@type":"Church","telephone":"123","email":"old@template.com","sameAs":["https://facebook.com/template"],"address":{"@type":"PostalAddress","streetAddress":"Old St"}}</script>
    <script type="application/ld+json">{not json</script>`;
  const r = bindContacts([page("<p>Hello</p>", head)], brief);
  const html = r.files[0].content;
  const m = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(html);
  assert.ok(m);
  const data = JSON.parse(m![1]);
  assert.equal(data.telephone, brief.phone);
  assert.equal(data.email, brief.email);
  assert.deepEqual(data.sameAs, ["https://facebook.com/gracechurch", "https://instagram.com/gracechurch"]);
  assert.equal(data.address.streetAddress, brief.address);
  assert.match(html, /\{not json/);
});

test("replaces a broken form with the client's contact details when no email is given", () => {
  const r = bindContacts([page(`<form action="#"><input name="name"></form>`)], { phone: "+1 555 010 2000", address: "12 Main St" });
  assert.doesNotMatch(r.files[0].content, /<form/);
  assert.match(r.files[0].content, /tel:\+15550102000/);
  assert.match(r.files[0].content, /12 Main St/);
});

test("flags a reference contact that survived", () => {
  const files = [page(`<a href="tel:999">Call</a><p>old@template.com</p>`)];
  const issues = strayContacts(files, brief);
  assert.ok(issues.some((x) => x.includes("tel:999")));
  assert.ok(issues.some((x) => x.includes("old@template.com")));
});
