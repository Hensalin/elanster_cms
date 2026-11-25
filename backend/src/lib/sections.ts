/* A small library of ready-made sections a client can add to a draft page (docs/ai-editor-roadmap.md §7, "Phase B.5").
   Each variant is a self-contained HTML fragment: inline-styled (so it can never clash with whatever class names the
   AI-generated page already uses) and built on the same CSS variable names aibrief.ts tells the generator to define
   (--primary, --secondary, --accent, --background, --surface, --text, --muted, --border), with a plain fallback colour
   on every var() so it still looks reasonable even if a token is missing. Copy is generic by design — meant to be
   personalised afterward with the text editor built in Phase A (DraftTextEditor), the same way a template's content
   is. Keep this list small and genuinely distinct rather than five near-identical card grids. */

export type SectionVariant = { id: string; name: string; description: string; html: string };
export type SectionType = { key: string; label: string; variants: SectionVariant[] };

const V = (name: string, fallback: string) => `var(--${name}, ${fallback})`;
const bg = V("background", "#fff"), surface = V("surface", "#f6f6f6"), text = V("text", "#101828"), muted = V("muted", "#667085"),
  border = V("border", "#e4e7ec"), primary = V("primary", "#2563eb"), accent = V("accent", "#2563eb");

const wrap = (inner: string, pad = "72px 24px") => `<section style="padding:${pad};background:${bg};color:${text}">
  <div style="max-width:1100px;margin:0 auto">${inner}</div>
</section>`;

const TESTIMONIALS: SectionVariant[] = [
  { id: "t1", name: "One large quote", description: "A single big testimonial, centred — best when you have one standout quote.", html: wrap(`
    <blockquote style="margin:0;text-align:center;max-width:720px;margin-inline:auto">
      <p style="font-size:clamp(22px,3.4vw,34px);line-height:1.35;font-weight:600;margin:0 0 24px">&ldquo;Replace this with your best customer quote — the one sentence people remember.&rdquo;</p>
      <footer style="color:${muted};font-size:15px">— Customer name, Role / Company</footer>
    </blockquote>`) },
  { id: "t2", name: "Three-card grid", description: "Three shorter quotes side by side, each with a name.", html: wrap(`
    <h2 style="margin:0 0 32px;font-size:clamp(24px,3vw,32px)">What people say</h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px">
      ${[1, 2, 3].map((i) => `<div style="background:${surface};border:1px solid ${border};border-radius:16px;padding:24px">
        <p style="margin:0 0 16px;line-height:1.55">&ldquo;Short, specific testimonial ${i}. Replace with a real quote from a real customer.&rdquo;</p>
        <div style="font-weight:600;font-size:14px">Name ${i}</div><div style="color:${muted};font-size:13px">Role, Company</div></div>`).join("")}
    </div>`) },
  { id: "t3", name: "Scrolling row", description: "A horizontally scrolling row of quotes — good for more than three.", html: wrap(`
    <h2 style="margin:0 0 24px;font-size:clamp(24px,3vw,32px)">Why people choose us</h2>
    <div style="display:flex;gap:18px;overflow-x:auto;padding-bottom:10px;scrollbar-width:thin">
      ${[1, 2, 3, 4].map((i) => `<div style="flex:0 0 280px;background:${surface};border:1px solid ${border};border-radius:16px;padding:22px">
        <p style="margin:0 0 14px;line-height:1.5">&ldquo;Quote ${i} goes here — keep it short and specific.&rdquo;</p>
        <div style="font-weight:600;font-size:14px">Name ${i}</div></div>`).join("")}
    </div>`) },
  { id: "t4", name: "Photo + quote split", description: "A portrait photo beside one longer, detailed quote.", html: wrap(`
    <div style="display:grid;grid-template-columns:200px 1fr;gap:36px;align-items:center">
      <div style="width:200px;height:200px;border-radius:50%;background:${surface};border:1px solid ${border};display:grid;place-items:center;color:${muted};font-size:13px;flex-shrink:0">Customer photo</div>
      <div><p style="font-size:clamp(18px,2.4vw,24px);line-height:1.5;margin:0 0 16px">&ldquo;A longer story about how this business helped — replace with a real, detailed testimonial.&rdquo;</p>
        <div style="font-weight:600">Name Surname</div><div style="color:${muted};font-size:14px">Role, Company</div></div>
    </div>`) },
  { id: "t5", name: "Minimal list", description: "A plain, divided list of short quotes — no cards, very understated.", html: wrap(`
    <div style="display:grid;gap:0">
      ${[1, 2, 3].map((i, idx) => `<div style="padding:22px 0;border-top:${idx ? `1px solid ${border}` : "none"}">
        <p style="margin:0 0 8px;font-size:17px">&ldquo;Quote ${i}. Keep these short — one or two sentences each.&rdquo;</p>
        <div style="color:${muted};font-size:13px">Name ${i}, Company</div></div>`).join("")}
    </div>`) },
];

const PRICING: SectionVariant[] = [
  { id: "p1", name: "Three tiers", description: "Classic three-column pricing with a highlighted middle plan.", html: wrap(`
    <h2 style="text-align:center;margin:0 0 36px;font-size:clamp(24px,3vw,32px)">Pricing</h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;align-items:start">
      ${["Starter", "Standard", "Premium"].map((name, i) => `<div style="background:${i === 1 ? primary : surface};color:${i === 1 ? "#fff" : text};border:1px solid ${i === 1 ? "transparent" : border};border-radius:16px;padding:28px;${i === 1 ? "transform:translateY(-8px);box-shadow:0 20px 40px -24px rgba(0,0,0,.35)" : ""}">
        <div style="font-weight:700;margin-bottom:6px">${name}</div>
        <div style="font-size:34px;font-weight:800;margin-bottom:4px">$0<span style="font-size:14px;font-weight:500;opacity:.8">/mo</span></div>
        <div style="font-size:13px;opacity:.8;margin-bottom:18px">Replace with a real price</div>
        <ul style="list-style:none;padding:0;margin:0 0 22px;display:grid;gap:8px;font-size:14px">
          ${["Feature one", "Feature two", "Feature three"].map((f) => `<li>✓ ${f}</li>`).join("")}</ul>
        <a href="#contact" style="display:block;text-align:center;padding:11px;border-radius:10px;background:${i === 1 ? "#fff" : primary};color:${i === 1 ? primary : "#fff"};text-decoration:none;font-weight:600">Choose ${name}</a>
      </div>`).join("")}
    </div>`) },
  { id: "p2", name: "Comparison table", description: "A simple feature-by-feature table across plans.", html: wrap(`
    <h2 style="margin:0 0 28px;font-size:clamp(24px,3vw,32px)">Compare plans</h2>
    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:480px">
      <thead><tr>${["Feature", "Starter", "Standard", "Premium"].map((h) => `<th style="text-align:left;padding:12px 14px;border-bottom:2px solid ${border};font-size:14px">${h}</th>`).join("")}</tr></thead>
      <tbody>${["Feature one", "Feature two", "Feature three", "Feature four"].map((f) => `<tr>
        <td style="padding:12px 14px;border-bottom:1px solid ${border};font-size:14px">${f}</td>
        ${[0, 1, 2].map((i) => `<td style="padding:12px 14px;border-bottom:1px solid ${border};color:${i >= 1 ? accent : muted}">${i >= 1 ? "✓" : "—"}</td>`).join("")}
      </tr>`).join("")}</tbody></table></div>`) },
  { id: "p3", name: "Single highlighted plan", description: "One plan only, spelled out in detail — simplest for a single-price business.", html: wrap(`
    <div style="max-width:440px;margin:0 auto;background:${surface};border:1px solid ${border};border-radius:20px;padding:36px;text-align:center">
      <div style="font-weight:700;margin-bottom:8px">Our pricing</div>
      <div style="font-size:44px;font-weight:800;margin-bottom:6px">$0</div>
      <div style="color:${muted};font-size:14px;margin-bottom:24px">Replace with the real price and terms</div>
      <ul style="list-style:none;padding:0;margin:0 0 26px;display:grid;gap:10px;text-align:left">
        ${["What's included one", "What's included two", "What's included three", "What's included four"].map((f) => `<li>✓ ${f}</li>`).join("")}</ul>
      <a href="#contact" style="display:inline-block;padding:13px 28px;border-radius:10px;background:${primary};color:#fff;text-decoration:none;font-weight:600">Get started</a>
    </div>`) },
  { id: "p4", name: "Horizontal list with badge", description: "Plans laid out left-to-right in a row, with a \"most popular\" tag.", html: wrap(`
    <h2 style="margin:0 0 28px;font-size:clamp(24px,3vw,32px)">Choose your plan</h2>
    <div style="display:flex;gap:18px;flex-wrap:wrap">
      ${["Basic", "Pro", "Enterprise"].map((name, i) => `<div style="position:relative;flex:1 1 220px;border:1px solid ${border};border-radius:14px;padding:24px;background:${bg}">
        ${i === 1 ? `<span style="position:absolute;top:-11px;left:20px;background:${accent};color:#fff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px">MOST POPULAR</span>` : ""}
        <div style="font-weight:700;margin-bottom:8px">${name}</div>
        <div style="font-size:26px;font-weight:800;margin-bottom:14px">$0/mo</div>
        <a href="#contact" style="font-size:14px;font-weight:600;color:${primary};text-decoration:none">Learn more →</a>
      </div>`).join("")}
    </div>`) },
  { id: "p5", name: "Minimal list, no cards", description: "A plain, borderless list of plans — understated, text-led.", html: wrap(`
    <div style="display:grid;gap:0">
      ${["Starter", "Standard", "Premium"].map((name, i) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:20px 0;border-top:${i ? `1px solid ${border}` : "none"}">
        <div><div style="font-weight:600;font-size:17px">${name}</div><div style="color:${muted};font-size:13px">Replace with a one-line description</div></div>
        <div style="font-size:22px;font-weight:700">$0<span style="font-size:13px;font-weight:400;color:${muted}">/mo</span></div>
      </div>`).join("")}
    </div>`) },
];

const FAQ: SectionVariant[] = [
  { id: "f1", name: "Accordion", description: "Click a question to expand its answer — no JavaScript needed.", html: wrap(`
    <h2 style="margin:0 0 24px;font-size:clamp(24px,3vw,32px)">Frequently asked questions</h2>
    <div style="display:grid;gap:10px;max-width:760px">
      ${[1, 2, 3, 4].map((i) => `<details style="background:${surface};border:1px solid ${border};border-radius:12px;padding:16px 18px">
        <summary style="cursor:pointer;font-weight:600">Question ${i} — replace with a real question</summary>
        <p style="margin:12px 0 0;color:${muted};line-height:1.55">Replace with a clear, specific answer.</p></details>`).join("")}
    </div>`) },
  { id: "f2", name: "Two columns", description: "A grid of short Q&As, two per row.", html: wrap(`
    <h2 style="margin:0 0 28px;font-size:clamp(24px,3vw,32px)">Questions? Answered.</h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:28px">
      ${[1, 2, 3, 4].map((i) => `<div><div style="font-weight:600;margin-bottom:8px">Question ${i}</div><div style="color:${muted};line-height:1.55">Replace with the answer.</div></div>`).join("")}
    </div>`) },
  { id: "f3", name: "Numbered list", description: "A simple numbered Q&A list, one column.", html: wrap(`
    <h2 style="margin:0 0 24px;font-size:clamp(24px,3vw,32px)">FAQ</h2>
    <ol style="list-style:none;counter-reset:faq;padding:0;margin:0;display:grid;gap:22px;max-width:700px">
      ${[1, 2, 3].map((i) => `<li style="counter-increment:faq;display:grid;grid-template-columns:36px 1fr;gap:14px">
        <span style="font-weight:800;color:${accent};font-size:20px">0${i}</span>
        <div><div style="font-weight:600;margin-bottom:6px">Question ${i}</div><div style="color:${muted};line-height:1.55">Replace with the answer.</div></div></li>`).join("")}
    </ol>`) },
  { id: "f4", name: "Side-by-side rows", description: "Question on the left, answer on the right, row by row.", html: wrap(`
    <h2 style="margin:0 0 24px;font-size:clamp(24px,3vw,32px)">Common questions</h2>
    <div style="display:grid;gap:0">
      ${[1, 2, 3].map((i, idx) => `<div style="display:grid;grid-template-columns:1fr 1.4fr;gap:24px;padding:22px 0;border-top:${idx ? `1px solid ${border}` : "none"}">
        <div style="font-weight:600">Question ${i}</div><div style="color:${muted};line-height:1.55">Replace with the answer.</div></div>`).join("")}
    </div>`) },
  { id: "f5", name: "Minimal centred", description: "A short, centred list of questions — good for only a few FAQs.", html: wrap(`
    <div style="text-align:center;max-width:620px;margin:0 auto">
      <h2 style="margin:0 0 28px;font-size:clamp(24px,3vw,32px)">A few things people ask</h2>
      ${[1, 2].map((i, idx) => `<div style="padding:18px 0;border-top:${idx ? `1px solid ${border}` : "none"}">
        <div style="font-weight:600;margin-bottom:6px">Question ${i}</div><div style="color:${muted};line-height:1.55">Replace with the answer.</div></div>`).join("")}
    </div>`) },
];

const h2 = (t: string, gap = "28px") => `<h2 style="margin:0 0 ${gap};font-size:clamp(24px,3vw,34px);line-height:1.15">${t}</h2>`;
const btn = (label: string, solid = true) => `<a href="#" style="display:inline-block;padding:12px 22px;border-radius:10px;font-weight:600;text-decoration:none;${solid ? `background:${primary};color:#fff` : `border:1px solid ${border};color:${text}`}">${label}</a>`;
const pic = (label: string, css: string) => `<div role="img" aria-label="${label}" style="${css};background:${surface};border:1px solid ${border}"></div>`;

const CTA: SectionVariant[] = [
  { id: "c1", name: "Centred statement", description: "One sentence and one button, centred.", html: wrap(`
    <div style="text-align:center;max-width:640px;margin:0 auto">${h2("Say what you want people to do next", "14px")}
      <p style="margin:0 0 24px;color:${muted};line-height:1.55">One short line on what happens after they click.</p>${btn("Plan your visit")}</div>`, "84px 24px") },
  { id: "c2", name: "Split with button panel", description: "The reason on the left, the action on the right.", html: wrap(`
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:28px;align-items:center;background:${surface};border:1px solid ${border};border-radius:20px;padding:36px">
      <div>${h2("A clear reason to act now", "10px")}<p style="margin:0;color:${muted};line-height:1.55">Two plain sentences that answer what they get and what it costs them.</p></div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:flex-end">${btn("Get started")}${btn("Ask a question", false)}</div></div>`) },
  { id: "c3", name: "Full-width band", description: "A coloured band with the button on the same line.", html: `<section style="padding:44px 24px;background:${primary};color:#fff">
    <div style="max-width:1100px;margin:0 auto;display:flex;gap:20px;align-items:center;justify-content:space-between;flex-wrap:wrap">
      <p style="margin:0;font-size:clamp(20px,2.6vw,28px);font-weight:600;line-height:1.25;max-width:640px">A single sentence that earns the click.</p>
      <a href="#" style="display:inline-block;padding:12px 22px;border-radius:10px;font-weight:700;text-decoration:none;background:#fff;color:${primary}">Take the next step</a></div></section>` },
];

const FEATURES: SectionVariant[] = [
  { id: "s1", name: "Three columns", description: "Three offers side by side, each with a drawn mark.", html: wrap(`${h2("What we offer")}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:28px">${["First offer", "Second offer", "Third offer"].map((t) => `<div>
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true" style="margin-bottom:14px"><circle cx="20" cy="20" r="17" stroke="${accent}" stroke-width="2.5"/><path d="M13 21l5 5 9-11" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <div style="font-weight:700;font-size:18px;margin-bottom:6px">${t}</div><div style="color:${muted};line-height:1.55">Two plain sentences about what it is and who it helps.</div></div>`).join("")}</div>`) },
  { id: "s2", name: "Rows with a rule", description: "A simple list: name on the left, description on the right.", html: wrap(`${h2("Ways we help")}
    <div>${["First way", "Second way", "Third way", "Fourth way"].map((t, i) => `<div style="display:grid;grid-template-columns:1fr 1.6fr;gap:24px;padding:20px 0;border-top:${i ? `1px solid ${border}` : `1px solid ${text}`}"><div style="font-weight:700">${t}</div><div style="color:${muted};line-height:1.55">What this looks like in practice, in one or two sentences.</div></div>`).join("")}</div>`) },
  { id: "s3", name: "Tiles of different size", description: "One wide tile and three narrower ones.", html: wrap(`${h2("What is on offer")}
    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:16px">
      <div style="grid-column:span 4;background:${surface};border:1px solid ${border};border-radius:18px;padding:30px;min-height:180px"><div style="font-weight:700;font-size:22px;margin-bottom:8px">The main thing</div><div style="color:${muted};line-height:1.55;max-width:420px">The offer most people come for, in two sentences.</div></div>
      <div style="grid-column:span 2;background:${primary};color:#fff;border-radius:18px;padding:30px"><div style="font-weight:700;font-size:18px;margin-bottom:8px">Second</div><div style="opacity:.85;line-height:1.5">A short line.</div></div>
      <div style="grid-column:span 2;background:${surface};border:1px solid ${border};border-radius:18px;padding:30px"><div style="font-weight:700;font-size:18px;margin-bottom:8px">Third</div><div style="color:${muted};line-height:1.5">A short line.</div></div>
      <div style="grid-column:span 4;background:${surface};border:1px solid ${border};border-radius:18px;padding:30px"><div style="font-weight:700;font-size:18px;margin-bottom:8px">Fourth</div><div style="color:${muted};line-height:1.55">Another offer, in one or two sentences.</div></div></div>`) },
];

const field = (label: string, input: string) => `<label style="display:grid;gap:4px;font-weight:600;font-size:14px">${label}${input}</label>`;
const inp = (extra: string) => `<input ${extra} style="padding:11px 12px;border:1px solid ${border};border-radius:10px;font:inherit">`;
const CONTACT: SectionVariant[] = [
  { id: "k1", name: "Details and form", description: "Contact details on the left, a message form on the right.", html: wrap(`
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:36px">
      <div>${h2("Get in touch", "14px")}<p style="margin:0 0 18px;color:${muted};line-height:1.55">Tell people how quickly you answer.</p>
        <div style="display:grid;gap:8px"><div><b>Address</b><br><span style="color:${muted}">[street, city]</span></div><div><b>Phone</b><br><span style="color:${muted}">[phone number]</span></div><div><b>Email</b><br><span style="color:${muted}">[email address]</span></div></div></div>
      <form action="mailto:" method="post" enctype="text/plain" style="display:grid;gap:12px">
        ${field("Your name", inp('name="name" type="text" autocomplete="name"'))}${field("Email", inp('name="email" type="email" autocomplete="email"'))}
        ${field("Message", `<textarea name="message" rows="4" style="padding:11px 12px;border:1px solid ${border};border-radius:10px;font:inherit"></textarea>`)}
        <button type="submit" style="justify-self:start;padding:12px 22px;border:0;border-radius:10px;background:${primary};color:#fff;font:inherit;font-weight:600;cursor:pointer">Send message</button></form></div>`) },
  { id: "k2", name: "Details strip", description: "Address, phone and email in one row, no form.", html: wrap(`${h2("Find us", "20px")}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;border-top:1px solid ${border};padding-top:22px">
      <div><div style="font-weight:700;margin-bottom:4px">Visit</div><div style="color:${muted};line-height:1.5">[street, city]<br>[opening times]</div></div>
      <div><div style="font-weight:700;margin-bottom:4px">Call</div><div style="color:${muted};line-height:1.5">[phone number]</div></div>
      <div><div style="font-weight:700;margin-bottom:4px">Write</div><div style="color:${muted};line-height:1.5">[email address]</div></div></div>`) },
];

const GALLERY: SectionVariant[] = [
  { id: "g1", name: "Even grid", description: "Six equal tiles. Click a tile in the preview to put a picture in it.", html: wrap(`${h2("Gallery")}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">${[1, 2, 3, 4, 5, 6].map(() => pic("Placeholder picture", "aspect-ratio:4/3;border-radius:14px")).join("")}</div>`) },
  { id: "g2", name: "Large and small", description: "One big picture with a strip of small ones beside it.", html: wrap(`${h2("Moments")}
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:14px">${pic("Placeholder picture", "grid-row:span 3;min-height:320px;border-radius:16px")}${[1, 2, 3].map(() => pic("Placeholder picture", "min-height:100px;border-radius:14px")).join("")}</div>`) },
];

const TEAM: SectionVariant[] = [
  { id: "p1", name: "Portrait grid", description: "Round portraits with a name and role under each.", html: wrap(`${h2("Meet the team")}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:26px">${["First name", "Second name", "Third name", "Fourth name"].map((n) => `<div style="text-align:center">${pic("Placeholder portrait", "width:120px;height:120px;border-radius:50%;margin:0 auto 12px")}<div style="font-weight:700">${n}</div><div style="color:${muted};font-size:15px">Role</div></div>`).join("")}</div>`) },
  { id: "p2", name: "One person, a short letter", description: "A featured leader with a few lines in their own voice.", html: wrap(`
    <div style="display:grid;grid-template-columns:minmax(200px,1fr) 2fr;gap:36px;align-items:center">${pic("Placeholder portrait", "aspect-ratio:4/5;border-radius:18px")}
      <div>${h2("A word from [name]", "14px")}<p style="margin:0 0 14px;color:${muted};line-height:1.65">Three or four sentences, written the way this person talks. Say who you are and what you hope visitors find here.</p><div style="font-weight:700">[Name], [role]</div></div></div>`) },
];

export const SECTION_LIBRARY: SectionType[] = [
  { key: "cta", label: "Call to action", variants: CTA },
  { key: "features", label: "Services", variants: FEATURES },
  { key: "contact", label: "Contact", variants: CONTACT },
  { key: "gallery", label: "Gallery", variants: GALLERY },
  { key: "team", label: "Team", variants: TEAM },
  { key: "testimonials", label: "Testimonials", variants: TESTIMONIALS },
  { key: "pricing", label: "Pricing", variants: PRICING },
  { key: "faq", label: "FAQ", variants: FAQ },
];
export const findVariant = (type: string, id: string) => SECTION_LIBRARY.find((t) => t.key === type)?.variants.find((v) => v.id === id) ?? null;
