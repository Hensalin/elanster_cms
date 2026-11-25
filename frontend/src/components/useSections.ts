"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/ui";
import type { DFile } from "@/components/DraftPreview";

export type PageSection = { index: number; tag: string; label: string; kind: string; start: number };

/** The blocks of one draft page (header, hero, events, footer…), re-read whenever the files change. Several screens use it:
    the style picker, the insert picker, and the preview's "add a section here" bars. */
export function useSections(draftId: string, page: string, files: DFile[] | undefined): PageSection[] | null {
  const [secs, setSecs] = useState<PageSection[] | null>(null);
  useEffect(() => {
    if (!files) return;
    let live = true;
    // An identical answer keeps the same array, so the preview is not rebuilt for nothing.
    const keep = (prev: PageSection[] | null, next: PageSection[]) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
    api(`/api/v1/admin/drafts/${draftId}/styles?page=${encodeURIComponent(page)}`).then((r) => { if (live) setSecs((p) => keep(p, r.sections)); }).catch(() => { if (live) setSecs([]); });
    return () => { live = false; };
  }, [draftId, page, files]);
  return secs;
}
