"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api } from "@/components/ui";
import { Browse } from "@/components/market/Browse";
import { pretty, type Home } from "@/lib/gallery";

/** One category: its title, a description built from the real count, and its templates with filters and sorting. */
export default function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = use(params); const [n, setN] = useState<number | null>(null);
  useEffect(() => { api("/api/v1/admin/templates/home").then((h: Home) => setN(h.categories.find((c) => c.slug === category)?.count ?? 0)).catch(() => {}); }, [category]);
  return (<div className="mk"><Link className="mk-link" href="/templates" style={{ display: "inline-block", margin: "6px 0 0" }}><ArrowLeft size={14} style={{ verticalAlign: -2 }} /> Marketplace home</Link>
    <Browse lockCategory initial={{ category }} title={pretty(category)} intro={n === null ? "" : n ? `${n} original ${pretty(category).toLowerCase()} website templates. Preview, customise, download or publish any of them.` : "No templates in this category."} /></div>);
}
