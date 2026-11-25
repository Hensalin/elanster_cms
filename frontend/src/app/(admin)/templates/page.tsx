"use client";
import { useState } from "react";
import { Search } from "lucide-react";
import { RefGallery } from "@/components/inspiration/RefGallery";
import { SyncBar } from "@/components/inspiration/SyncBar";

/** Templates: Framer and Webflow marketplace designs by category, previewed live. Use one as a design reference to build an original website. */
export default function Templates() {
  const [q, setQ] = useState("");
  return (<div className="mk tpl-page">
    <div className="mk-hero tpl-hero" style={{ paddingBottom: 10 }}>
      <div><span className="mk-eyebrow">Templates</span><h1 style={{ fontSize: "clamp(2.2rem,5vw,4rem)" }}>Designs to start from.</h1>
        <p>Framer and Webflow marketplace designs by category, previewed live. Pick one as a design reference and the AI builds an original website from your own content.</p></div>
      <label className="mk-search tpl-search"><Search size={16} aria-hidden /><span style={{ position: "absolute", left: -9999 }}>Search designs</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, creator or category" /></label>
    </div>
    <SyncBar /><RefGallery q={q} /></div>);
}
