#!/usr/bin/env python3
"""Template factory: builds original Framer/Webflow-style static websites (category x style) into backend/templates/."""
import json, os, shutil, sys
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "templates")

def T(s, **k):
    for a, b in k.items(): s = s.replace(f"<<{a}>>", b)
    return s
def w(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "w", encoding="utf8").write(s)
Q = lambda k, l, t="text", d="", r=False, h="": {"key": k, "label": l, "type": t, "default": d, "required": r, "help": h}

# ───────────────────────── category packs ─────────────────────────
COLOR = lambda d: Q("primary_color", "Main colour", "color", d)
CONTACT = [Q("address", "Address", "text", "Your street, your city"), Q("phone", "Phone", "text", "+91 00000 00000"), Q("email", "Email", "text", "hello@example.com")]
PACKS = {
 "church": dict(name="Church", folder="church", eyebrow="Welcome home", sub="welcome", cta1="Plan a visit", cta2="Our story", feat="ministries",
   feat_eyebrow="Get involved", feat_title="A place for everyone", feat_blurb="Find a group, serve, and grow together with us.",
   panel="service_times", panel_eyebrow="Join us", panel_title="Service times", panel_text="Come as you are. Everyone is welcome.",
   stats=[("founded", "Year founded", ""), ("members", "Church family", "+"), ("ministries_count", "Ministries", "")],
   about="about", about_title="Who we are", nav_feat="Ministries", nav_cta="Plan a visit", cta_title="We would love to meet you", cta_text="Join us this Sunday.",
   quote="verse", quote_by="verse_ref", contact_title="Plan your visit", marquee=True,
   questions=[Q("tagline", "Welcome headline", "text", "A place to belong, believe and become", True),
     Q("welcome", "Welcome message", "textarea", "Join us this Sunday and experience a loving community, uplifting worship and a message of hope."),
     Q("service_times", "Service times (one per line)", "list", "Sunday Worship — 9:00 AM\nWednesday Prayer — 7:00 PM\nYouth Fellowship — Friday 6:30 PM", True),
     Q("ministries", "Ministries (one per line)", "list", "Children\nYouth\nWomen\nMen\nWorship Team\nOutreach", True),
     Q("about", "About your church", "textarea", "We are a community of people who love God and love others. Our church began with a small group praying together and has grown into a welcoming family."),
     Q("founded", "Year founded", "text", "1995"), Q("members", "Number of members", "text", "350"), Q("ministries_count", "Number of ministries", "text", "6"),
     Q("verse", "Favourite verse or quote", "text", "Love one another as I have loved you."), Q("verse_ref", "Reference", "text", "John 13:34")] + CONTACT),
 "it-service": dict(name="IT Service", folder="it-service", eyebrow="IT solutions", sub="about_short", cta1="Get a free quote", cta2="Our services", feat="services",
   feat_eyebrow="What we do", feat_title="Services built for growth", feat_blurb="Reliable, secure and scalable technology from idea to support.",
   panel="strengths", panel_eyebrow="Why us", panel_title="Why clients choose us", panel_text="Senior engineers, clear communication and delivery you can rely on.",
   stats=[("years", "Years of experience", "+"), ("clients", "Happy clients", "+"), ("projects", "Projects delivered", "+")],
   about="about", about_title="Who we are", nav_feat="Services", nav_cta="Get a quote", cta_title="Ready to build something great?", cta_text="Tell us about your project and get a free quote.",
   quote="testimonial", quote_by="testimonial_by", contact_title="Tell us about your project", marquee=True,
   questions=[Q("tagline", "Headline", "text", "Technology that moves your business forward", True),
     Q("about_short", "Short intro", "textarea", "We design, build and support software, cloud and IT systems for growing companies."),
     Q("about", "About your company", "textarea", "We are a team of engineers and designers who turn ideas into dependable digital products. From websites to cloud infrastructure, we deliver on time and support you after launch."),
     Q("services", "Services (one per line)", "list", "Web Development\nMobile Apps\nCloud & DevOps\nCyber Security\nIT Support\nUI/UX Design", True),
     Q("strengths", "Why choose you (one per line)", "list", "Senior engineers on every project\nFixed prices, no surprises\n24/7 support after launch\nSecurity built in from day one"),
     Q("years", "Years of experience", "text", "8"), Q("clients", "Number of clients", "text", "120"), Q("projects", "Projects delivered", "text", "300"),
     Q("testimonial", "Client testimonial", "text", "They delivered ahead of schedule and the quality was outstanding."), Q("testimonial_by", "Testimonial by", "text", "Priya S., Operations Head")] + CONTACT),
 "business": dict(name="Business", folder="business", eyebrow="Trusted since day one", sub="about_short", cta1="Contact us", cta2="Our services", feat="services",
   feat_eyebrow="What we offer", feat_title="Everything you need, done well", feat_blurb="Honest pricing, quality work and people who care.",
   panel="strengths", panel_eyebrow="Why us", panel_title="The difference you will notice", panel_text="We treat every customer like our only customer.",
   stats=[("years", "Years in business", "+"), ("customers", "Happy customers", "+"), ("projects", "Projects completed", "+")],
   about="about", about_title="Our story", nav_feat="Services", nav_cta="Contact us", cta_title="Let us talk about your needs", cta_text="Get in touch for a free consultation.",
   quote="testimonial", quote_by="testimonial_by", contact_title="Get in touch", marquee=True,
   questions=[Q("tagline", "Headline", "text", "Reliable service you can trust", True),
     Q("about_short", "Short intro", "textarea", "We are a local business focused on quality, honest pricing and happy customers."),
     Q("about", "About your business", "textarea", "Our business started with a simple idea: do great work and treat people well. Today we serve customers across the region with the same care."),
     Q("services", "Services (one per line)", "list", "Consulting\nInstallation\nMaintenance\nTraining\nCustom Projects\nSupport", True),
     Q("strengths", "Why choose you (one per line)", "list", "Transparent pricing\nExperienced team\nOn-time delivery\nFriendly after-sales support"),
     Q("years", "Years in business", "text", "10"), Q("customers", "Number of customers", "text", "500"), Q("projects", "Projects completed", "text", "1200"),
     Q("testimonial", "Customer testimonial", "text", "Professional, friendly and always on time. Highly recommended."), Q("testimonial_by", "Testimonial by", "text", "Ravi K., Customer")] + CONTACT),
}

# ───────────────────────── shared CSS ─────────────────────────
BASE = """*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}img{max-width:100%}a{color:inherit;text-decoration:none}ul{list-style:none;padding:0}
body{font-family:var(--body);color:var(--ink);background:var(--bg);line-height:1.65;-webkit-font-smoothing:antialiased}
.wrap{max-width:1160px;margin:0 auto;padding:0 24px}.center{text-align:center}
section{padding:96px 0;position:relative}
h1,h2,h3{font-family:var(--head);line-height:1.08;letter-spacing:-.03em}
h1{font-size:clamp(2.6rem,7vw,5rem)}h2{font-size:clamp(2rem,4.6vw,3.2rem);margin:10px 0 16px}h3{font-size:1.2rem;letter-spacing:-.01em}
.eyebrow{font-weight:700;text-transform:uppercase;letter-spacing:.14em;font-size:.78rem;color:var(--p)}
.lead{color:var(--mut);font-size:1.15rem;max-width:620px}.center .lead{margin:0 auto}
.btn{display:inline-flex;align-items:center;gap:8px;padding:15px 30px;font-weight:700;font-size:1rem;transition:.28s cubic-bezier(.2,.8,.2,1);cursor:pointer;border:0}
.btns{display:flex;gap:14px;flex-wrap:wrap;margin-top:34px}.center .btns{justify-content:center}
header{position:sticky;top:0;z-index:50}nav{display:flex;align-items:center;justify-content:space-between;height:76px}
.brand{font-weight:800;font-size:1.3rem;letter-spacing:-.03em}nav ul{display:flex;align-items:center;gap:30px}nav ul a{font-weight:500;opacity:.85}nav ul a:hover{opacity:1;color:var(--p)}
.menu{display:none;background:none;border:0;font-size:1.7rem;color:inherit;cursor:pointer}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:22px;margin-top:46px;counter-reset:n}
.fcard{counter-increment:n;padding:30px;transition:.35s cubic-bezier(.2,.8,.2,1)}.fcard:before{content:counter(n,decimal-leading-zero);display:block;font-weight:800;color:var(--p);margin-bottom:34px;letter-spacing:.06em}
.fcard h3{margin-bottom:6px}.fcard p{color:var(--mut);font-size:.98rem}
.split{display:grid;grid-template-columns:1.05fr .95fr;gap:64px;align-items:center}
.panel{padding:40px}.panel li{padding:15px 0;border-bottom:1px solid var(--line);font-weight:500}.panel li:last-child{border:0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:28px;text-align:center}.stat b{display:block;font-family:var(--head);font-size:clamp(2.6rem,5vw,4rem);letter-spacing:-.04em;color:var(--p);line-height:1}.stat span{color:var(--mut);font-size:.95rem}
.quote{font-family:var(--head);font-size:clamp(1.6rem,3.4vw,2.5rem);letter-spacing:-.02em;line-height:1.25;max-width:860px;margin:0 auto;text-align:center}.qby{margin-top:18px;color:var(--mut);text-align:center}
.marquee{overflow:hidden;white-space:nowrap;padding:22px 0;border-block:1px solid var(--line)}.marquee div{display:inline-flex;gap:56px;animation:mq 30s linear infinite;padding-left:56px}.marquee span{font-weight:700;font-size:1.15rem;opacity:.7;text-transform:uppercase;letter-spacing:.08em}
@keyframes mq{to{transform:translateX(-50%)}}
.ctaband{padding:80px 24px;text-align:center}
footer{padding:64px 0 28px;font-size:.95rem}footer .fg{display:grid;grid-template-columns:2fr 1fr 1fr;gap:34px}footer b{display:block;margin-bottom:10px}.copy{margin-top:40px;padding-top:22px;border-top:1px solid var(--line);color:var(--mut);font-size:.88rem}
.js .reveal{opacity:0;transform:translateY(28px);transition:opacity .8s,transform .8s cubic-bezier(.2,.8,.2,1)}.js .reveal.in{opacity:1;transform:none}
@media(max-width:860px){.split{grid-template-columns:1fr;gap:36px}nav ul{display:none;position:absolute;top:76px;left:0;right:0;flex-direction:column;align-items:flex-start;padding:22px 24px;gap:16px;background:var(--bg);border-bottom:1px solid var(--line)}nav ul.open{display:flex}.menu{display:block}section{padding:68px 0}footer .fg{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.marquee div{animation:none}.js .reveal{opacity:1;transform:none}}
"""
JS = """document.documentElement.classList.add('js');
document.querySelector('.menu').onclick=function(){document.querySelector('nav ul').classList.toggle('open')};
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});
document.querySelectorAll('.reveal').forEach(function(el){io.observe(el)});
"""

# ───────────────────────── styles ─────────────────────────
STYLES = {
 "aurora": dict(name="Aurora", blurb="dark, glowing, glass cards", colors=dict(church="#8b5cf6", **{"it-service": "#38bdf8"}, business="#f59e0b"),
  vars=":root{--p:{{primary_color}};--p2:color-mix(in srgb,var(--p) 55%,#ec4899);--bg:#07070d;--ink:#f4f4f8;--mut:#9a9ab0;--line:rgba(255,255,255,.1);--head:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;--body:Inter,system-ui,-apple-system,'Segoe UI',sans-serif}",
  css="""
header{background:rgba(7,7,13,.6);backdrop-filter:blur(16px);border-bottom:1px solid var(--line)}
.brand{background:linear-gradient(90deg,#fff,var(--p));-webkit-background-clip:text;background-clip:text;color:transparent}
nav .cta{background:#fff;color:#0b0b14!important;padding:10px 22px;border-radius:999px;font-weight:700;opacity:1}
.hero{padding:120px 0 90px;overflow:hidden}.glow{position:absolute;border-radius:50%;filter:blur(110px);opacity:.55;pointer-events:none}
.g1{width:520px;height:520px;background:var(--p);top:-160px;left:-120px}.g2{width:480px;height:480px;background:var(--p2);top:40px;right:-140px;opacity:.4}
.hero .wrap{position:relative}.pill{display:inline-flex;align-items:center;gap:10px;padding:8px 18px;border:1px solid var(--line);border-radius:999px;background:rgba(255,255,255,.05);font-size:.85rem;font-weight:600;margin-bottom:28px}.pill i{width:8px;height:8px;border-radius:50%;background:var(--p);box-shadow:0 0 12px var(--p)}
.hero h1{background:linear-gradient(180deg,#fff 30%,rgba(255,255,255,.6));-webkit-background-clip:text;background-clip:text;color:transparent;max-width:900px;margin:0 auto}
.hero .sub{color:var(--mut);font-size:1.25rem;max-width:640px;margin:26px auto 0}
.btn.pri{background:linear-gradient(135deg,var(--p),var(--p2));color:#fff;border-radius:999px;box-shadow:0 10px 40px -8px var(--p)}.btn.pri:hover{transform:translateY(-3px);box-shadow:0 18px 50px -6px var(--p)}
.btn.gho{border-radius:999px;background:rgba(255,255,255,.06);border:1px solid var(--line);color:#fff;backdrop-filter:blur(8px)}.btn.gho:hover{background:rgba(255,255,255,.12)}
.mock{max-width:880px;margin:70px auto 0;border:1px solid var(--line);border-radius:24px;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.02));padding:18px;box-shadow:0 40px 120px -30px var(--p);text-align:left}
.mock .bar{display:flex;gap:7px;margin-bottom:18px}.mock .bar i{width:11px;height:11px;border-radius:50%;background:rgba(255,255,255,.25)}
.mock .row{display:flex;flex-wrap:wrap;gap:10px;padding:10px}.chip{padding:10px 18px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid var(--line);font-weight:600;font-size:.92rem}
.mock .ln{height:10px;border-radius:6px;background:rgba(255,255,255,.1);margin:14px 10px}.mock .ln.s{width:60%}.mock .ln.m{width:82%}
.fcard,.panel{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px solid var(--line);border-radius:24px;backdrop-filter:blur(10px)}
.fcard:hover{transform:translateY(-8px);border-color:var(--p);box-shadow:0 30px 70px -30px var(--p)}
.marquee{background:rgba(255,255,255,.02)}.alt{background:rgba(255,255,255,.025)}
.ctaband{background:radial-gradient(700px 300px at 50% 0,var(--p),transparent 70%),linear-gradient(180deg,#0e0e1a,#07070d);border-top:1px solid var(--line)}
.ctaband h2{max-width:720px;margin:0 auto 14px}footer{border-top:1px solid var(--line);color:var(--mut)}footer b{color:#fff}
"""),
 "editorial": dict(name="Editorial", blurb="light, elegant serif, magazine-like", colors=dict(church="#9a3412", **{"it-service": "#1d4ed8"}, business="#065f46"),
  vars=":root{--p:{{primary_color}};--bg:#faf8f4;--ink:#1a1a1a;--mut:#6b655d;--line:#e4ddd2;--head:ui-serif,Georgia,'Iowan Old Style','Times New Roman',serif;--body:Inter,system-ui,-apple-system,'Segoe UI',sans-serif}",
  css="""
h1,h2,h3{letter-spacing:-.02em;font-weight:500}h1{font-size:clamp(3rem,8vw,6.4rem);line-height:.98}
header{background:var(--bg);border-bottom:1px solid var(--line)}.brand{font-family:var(--head);font-weight:600;font-size:1.5rem}
nav .cta{border:1.5px solid var(--ink);padding:9px 22px;border-radius:999px;font-weight:600;opacity:1}nav .cta:hover{background:var(--ink);color:#fff!important}
.hero{padding:90px 0 70px}.hero .hgrid{display:grid;grid-template-columns:1.6fr .8fr;gap:60px;align-items:end}
.hero h1 em{font-style:italic;color:var(--p)}.hero .sub{font-size:1.25rem;color:var(--mut);max-width:560px;margin-top:28px}
.index{border-top:2px solid var(--ink);padding-top:14px}.index small{font-weight:700;letter-spacing:.14em;text-transform:uppercase;font-size:.72rem}.index li{padding:11px 0;border-bottom:1px solid var(--line);font-family:var(--head);font-size:1.15rem;display:flex;justify-content:space-between}.index li:after{content:'→';color:var(--p)}
.btn.pri{background:var(--ink);color:#fff;border-radius:999px}.btn.pri:hover{background:var(--p);transform:translateY(-2px)}.btn.gho{border:1.5px solid var(--ink);border-radius:999px}.btn.gho:hover{background:var(--ink);color:#fff}
.rule{border:0;border-top:1px solid var(--line)}
.grid3{display:block;border-top:2px solid var(--ink);margin-top:44px}.fcard{display:grid;grid-template-columns:90px 1fr auto;gap:20px;align-items:baseline;padding:26px 6px;border-bottom:1px solid var(--line);border-radius:0}.fcard:before{margin:0}.fcard h3{font-family:var(--head);font-size:clamp(1.5rem,3vw,2.2rem);font-weight:500}.fcard p{display:none}.fcard:after{content:'→';font-size:1.5rem;color:var(--p);transition:.3s}.fcard:hover{padding-left:24px;background:#fff}.fcard:hover:after{transform:translateX(8px)}
.panel{background:#fff;border:1px solid var(--line);border-radius:4px}.alt{background:#f1ece3}
.stat b{font-weight:500}.quote{font-style:italic}.marquee{background:var(--ink);color:#faf8f4;border:0}
.ctaband{background:var(--p);color:#fff}.ctaband .btn.pri{background:#fff;color:var(--ink)}.ctaband h2{font-size:clamp(2.2rem,5vw,3.8rem)}
footer{background:var(--ink);color:#c9c2b6}footer b{color:#fff}footer .copy{border-color:#333}
@media(max-width:860px){.hero .hgrid{grid-template-columns:1fr}.fcard{grid-template-columns:50px 1fr auto}}
"""),
 "bento": dict(name="Bento", blurb="clean light UI with rounded bento tiles", colors=dict(church="#2563eb", **{"it-service": "#7c3aed"}, business="#ea580c"),
  vars=":root{--p:{{primary_color}};--bg:#f5f5f7;--ink:#111114;--mut:#6e6e78;--line:#e6e6ec;--head:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;--body:Inter,system-ui,-apple-system,'Segoe UI',sans-serif}",
  css="""
header{background:rgba(245,245,247,.8);backdrop-filter:blur(14px)}nav{height:72px}
nav .cta{background:var(--ink);color:#fff!important;padding:10px 22px;border-radius:14px;font-weight:600;opacity:1}
.hero{padding:70px 0 40px}.hero .hgrid{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center}
.hero h1{font-size:clamp(2.6rem,6vw,4.6rem);font-weight:800}.hero .sub{font-size:1.2rem;color:var(--mut);margin-top:22px;max-width:520px}
.btn.pri{background:var(--p);color:#fff;border-radius:16px}.btn.pri:hover{transform:translateY(-3px);box-shadow:0 14px 34px -10px var(--p)}.btn.gho{background:#fff;border-radius:16px;border:1px solid var(--line)}.btn.gho:hover{background:var(--ink);color:#fff}
.tiles{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:150px;gap:14px}.tile{border-radius:28px;padding:22px;display:flex;flex-direction:column;justify-content:flex-end;font-weight:700}
.t1{background:var(--p);color:#fff;grid-row:span 2}.t2{background:#fff}.t3{background:var(--ink);color:#fff}.t4{background:color-mix(in srgb,var(--p) 14%,#fff);grid-column:span 2;grid-row:span 1}
.tile b{font-size:2.6rem;letter-spacing:-.04em;line-height:1}.tile span{font-size:.9rem;opacity:.75;font-weight:500}
.grid3{grid-template-columns:repeat(3,1fr);grid-auto-rows:minmax(190px,auto)}.fcard{background:#fff;border-radius:28px;border:1px solid var(--line);display:flex;flex-direction:column;justify-content:space-between}.fcard:before{margin-bottom:30px;color:var(--p)}
.fcard:nth-child(1){grid-column:span 2;background:var(--p);color:#fff}.fcard:nth-child(1):before,.fcard:nth-child(1) p{color:rgba(255,255,255,.8)}.fcard:nth-child(4){grid-column:span 2;background:var(--ink);color:#fff}.fcard:nth-child(4) p{color:#aaa}
.fcard:hover{transform:translateY(-6px);box-shadow:0 26px 50px -26px rgba(0,0,0,.35)}
.panel{background:#fff;border-radius:32px;border:1px solid var(--line)}.alt{background:transparent}.marquee{border:0;background:#fff;border-radius:999px;margin:0 24px}
.ctaband{margin:0 24px;border-radius:40px;background:var(--p);color:#fff;padding:90px 24px}.ctaband .btn.pri{background:#fff;color:var(--ink)}
footer{color:var(--mut)}footer b{color:var(--ink)}
@media(max-width:860px){.hero .hgrid{grid-template-columns:1fr}.grid3{grid-template-columns:1fr}.fcard:nth-child(n){grid-column:auto}}
"""),
 "neo": dict(name="Neo", blurb="bold, colourful, thick outlines", colors=dict(church="#ff5c8a", **{"it-service": "#22c55e"}, business="#3b82f6"),
  vars=":root{--p:{{primary_color}};--bg:#fffbea;--ink:#111;--mut:#444;--line:#111;--head:'Arial Black',Impact,system-ui,sans-serif;--body:Inter,system-ui,-apple-system,'Segoe UI',sans-serif}",
  css="""
h1,h2,h3{letter-spacing:-.045em;font-weight:900;text-transform:none}h3{letter-spacing:-.02em}
header{background:var(--bg);border-bottom:3px solid var(--ink)}.brand{font-family:var(--head);font-size:1.4rem}
nav .cta{background:var(--p);border:3px solid var(--ink);padding:9px 20px;font-weight:800;box-shadow:4px 4px 0 var(--ink);opacity:1}nav .cta:hover{transform:translate(2px,2px);box-shadow:2px 2px 0 var(--ink)}
.hero{padding:80px 0 60px;overflow:hidden}.hero h1{font-size:clamp(3rem,9vw,7rem);line-height:.95}.hero h1 mark{background:var(--p);padding:0 .12em;border:3px solid var(--ink);box-shadow:6px 6px 0 var(--ink);display:inline-block;transform:rotate(-1.5deg)}
.hero .sub{font-size:1.3rem;max-width:620px;margin-top:30px;font-weight:500}
.sticker{position:absolute;right:6%;bottom:70px;z-index:2;width:150px;height:150px;border-radius:50%;background:#ffd23f;border:3px solid var(--ink);box-shadow:6px 6px 0 var(--ink);display:grid;place-items:center;text-align:center;font-weight:900;font-size:1rem;transform:rotate(12deg);animation:wob 5s ease-in-out infinite}
@keyframes wob{50%{transform:rotate(-8deg) scale(1.06)}}
.btn{border:3px solid var(--ink);box-shadow:6px 6px 0 var(--ink);font-weight:800}.btn:hover{transform:translate(3px,3px);box-shadow:3px 3px 0 var(--ink)}.btn.pri{background:var(--p);color:var(--ink)}.btn.gho{background:#fff;color:var(--ink)}
.marquee{background:var(--ink);color:var(--bg);border:0;padding:18px 0}.marquee span{opacity:1;font-family:var(--head)}
.fcard{background:#fff;border:3px solid var(--ink);box-shadow:8px 8px 0 var(--ink);border-radius:0}.fcard:nth-child(3n+1){background:color-mix(in srgb,var(--p) 30%,#fff)}.fcard:nth-child(3n+2){background:#ffe66d}.fcard:nth-child(3n){background:#a0e7e5}
.fcard:before{color:var(--ink);font-family:var(--head)}.fcard:hover{transform:translate(-4px,-4px);box-shadow:12px 12px 0 var(--ink)}.fcard p{color:var(--ink)}
.panel{background:#fff;border:3px solid var(--ink);box-shadow:10px 10px 0 var(--ink)}.alt{background:#ffe66d;border-block:3px solid var(--ink)}
.stat b{font-family:var(--head);color:var(--ink);-webkit-text-stroke:0}.quote{font-family:var(--head)}
.ctaband{background:var(--p);border-block:3px solid var(--ink)}.ctaband h2{font-size:clamp(2.4rem,6vw,4.6rem)}footer{background:var(--ink);color:#ddd}footer b{color:#fff}footer .copy{border-color:#444}
@media(max-width:860px){.sticker{display:none}}
"""),
}

# ───────────────────────── page builders ─────────────────────────
def hero(style, p):
    k = dict(eyebrow=p["eyebrow"], sub=p["sub"], cta1=p["cta1"], cta2=p["cta2"], feat=p["feat"])
    btns = T('<div class="btns"><a class="btn pri" href="contact.html"><<cta1>></a><a class="btn gho" href="about.html"><<cta2>></a></div>', **k)
    if style == "aurora":
        return T('<section class="hero"><div class="glow g1"></div><div class="glow g2"></div><div class="wrap center"><span class="pill"><i></i><<eyebrow>></span><h1>{{tagline}}</h1><p class="sub">{{<<sub>>}}</p>' + btns +
          '<div class="mock reveal"><div class="bar"><i></i><i></i><i></i></div><div class="row">{{#each <<feat>>}}<span class="chip">{{this}}</span>{{/each}}</div><div class="ln m"></div><div class="ln s"></div></div></div></section>', **k)
    if style == "editorial":
        return T('<section class="hero"><div class="wrap hgrid"><div><span class="eyebrow"><<eyebrow>></span><h1 style="margin-top:18px">{{tagline}}</h1><p class="sub">{{<<sub>>}}</p>' + btns +
          '</div><div class="index"><small><<fe>></small><ul>{{#each <<feat>>}}<li>{{this}}</li>{{/each}}</ul></div></div></section>', fe=p["feat_eyebrow"], **k)
    if style == "bento":
        st = p["stats"]
        tiles = f'<div class="tile t1"><b>{{{{{st[0][0]}}}}}{st[0][2]}</b><span>{st[0][1]}</span></div><div class="tile t2"><b>{{{{{st[1][0]}}}}}{st[1][2]}</b><span>{st[1][1]}</span></div><div class="tile t3"><b>{{{{{st[2][0]}}}}}{st[2][2]}</b><span>{st[2][1]}</span></div><div class="tile t4"><span>{p["eyebrow"]}</span></div>'
        return T('<section class="hero"><div class="wrap hgrid"><div><span class="eyebrow"><<eyebrow>></span><h1 style="margin-top:16px">{{tagline}}</h1><p class="sub">{{<<sub>>}}</p>' + btns + '</div><div class="tiles reveal">' + tiles + '</div></div></section>', **k)
    return T('<section class="hero"><div class="sticker"><<eyebrow>> ★</div><div class="wrap"><h1><mark>{{tagline}}</mark></h1><p class="sub">{{<<sub>>}}</p>' + btns + '</div></section>', **k)

def marquee(p):
    it = '{{#each %s}}<span>{{this}}</span>{{/each}}' % p["feat"]
    return f'<div class="marquee"><div>{it}{it}{it}{it}</div></div>'
def features(p):
    return T('<section><div class="wrap"><span class="eyebrow"><<e>></span><h2><<t>></h2><p class="lead"><<b>></p><div class="grid3">{{#each <<f>>}}<div class="fcard reveal"><h3>{{this}}</h3><p>Designed with care, delivered with quality.</p></div>{{/each}}</div></div></section>',
             e=p["feat_eyebrow"], t=p["feat_title"], b=p["feat_blurb"], f=p["feat"])
def panel(p):
    return T('<section class="alt"><div class="wrap split"><div class="reveal"><span class="eyebrow"><<e>></span><h2><<t>></h2><p class="lead"><<x>></p></div><div class="panel reveal"><ul>{{#each <<v>>}}<li>{{this}}</li>{{/each}}</ul></div></div></section>',
             e=p["panel_eyebrow"], t=p["panel_title"], x=p["panel_text"], v=p["panel"])
def stats(p):
    cells = "".join(f'<div class="stat reveal"><b>{{{{{v}}}}}{s}</b><span>{l}</span></div>' for v, l, s in p["stats"])
    return f'<section><div class="wrap stats">{cells}</div></section>'
def quote(p):
    return T('<section class="alt"><div class="wrap"><p class="quote reveal">“{{<<q>>}}”</p><p class="qby">— {{<<b>>}}</p></div></section>', q=p["quote"], b=p["quote_by"])
def cta(p):
    return T('<section class="ctaband"><div class="wrap"><h2><<t>></h2><p class="lead" style="margin:0 auto;color:inherit;opacity:.85"><<x>></p><div class="btns" style="justify-content:center"><a class="btn pri" href="contact.html"><<c>></a></div></div></section>', t=p["cta_title"], x=p["cta_text"], c=p["cta1"])

def shell(style, p, title, body, active):
    nav = [("index.html", "Home"), ("about.html", "About"), ("services.html", p["nav_feat"])]
    links = "".join(f'<li><a href="{h}">{t}</a></li>' for h, t in nav) + f'<li><a class="cta" href="contact.html">{p["nav_cta"]}</a></li>'
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} — {{{{site_name}}}}</title><meta name="description" content="{{{{tagline}}}}">
<link rel="stylesheet" href="css/style.css"></head><body>
<header><div class="wrap"><nav><a class="brand" href="index.html">{{{{site_name}}}}</a><ul>{links}</ul><button class="menu" aria-label="Menu">☰</button></nav></div></header>
{body}
<footer><div class="wrap"><div class="fg"><div><b>{{{{site_name}}}}</b><p>{{{{tagline}}}}</p></div><div><b>Explore</b><p><a href="about.html">About</a><br><a href="services.html">{p["nav_feat"]}</a><br><a href="contact.html">Contact</a></p></div><div><b>Contact</b><p>{{{{address}}}}<br>{{{{phone}}}}<br>{{{{email}}}}</p></div></div>
<div class="copy">© {{{{year}}}} {{{{site_name}}}}. All rights reserved.</div></div></footer>
<script src="js/main.js"></script></body></html>"""

def build(cat, style):
    p, s = PACKS[cat], STYLES[style]; slug = f"{cat}-{style}"; d = f"{OUT}/{p['folder']}/{slug}"
    shutil.rmtree(d, ignore_errors=True)
    mq = marquee(p) if p["marquee"] else ""
    w(f"{d}/index.html", shell(style, p, "Home", hero(style, p) + mq + features(p) + panel(p) + stats(p) + quote(p) + cta(p), "home"))
    w(f"{d}/about.html", shell(style, p, "About", T('<section><div class="wrap split"><div class="reveal"><span class="eyebrow">About us</span><h2><<t>></h2><p class="lead">{{<<a>>}}</p></div><div class="panel reveal"><ul>{{#each <<v>>}}<li>{{this}}</li>{{/each}}</ul></div></div></section>', t=p["about_title"], a=p["about"], v=p["panel"]) + stats(p) + quote(p) + cta(p), "about"))
    w(f"{d}/services.html", shell(style, p, p["nav_feat"], features(p) + cta(p), "services"))
    w(f"{d}/contact.html", shell(style, p, "Contact", T('<section><div class="wrap split"><div class="reveal"><span class="eyebrow">Contact</span><h2><<t>></h2><p class="lead">{{address}}</p><p style="margin-top:18px"><b>Phone</b> {{phone}}<br><b>Email</b> <a href="mailto:{{email}}" style="text-decoration:underline">{{email}}</a></p></div><div class="panel reveal"><ul>{{#each <<v>>}}<li>{{this}}</li>{{/each}}</ul></div></div></section>', t=p["contact_title"], v=p["panel"]), "contact"))
    w(f"{d}/css/style.css", s["vars"] + "\n" + BASE + s["css"]); w(f"{d}/js/main.js", JS)
    qs = [dict(q) for q in p["questions"]] + [COLOR(s["colors"][cat])]
    json.dump({"name": f"{p['name']} {s['name']}", "description": f"Original {s['blurb']} design for {p['name'].lower()} websites: animated hero, sections, stats, testimonial and contact page.", "questions": qs}, open(f"{d}/template.json", "w"), indent=2)
    return slug

if __name__ == "__main__":
    n = [build(c, st) for c in PACKS for st in STYLES]; print(len(n), "templates:", ", ".join(n))
