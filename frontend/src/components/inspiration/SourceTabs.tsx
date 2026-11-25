"use client";

/** Tabs for where designs come from. `extra` adds tabs before these (the Templates page adds "Our templates"). */
export function SourceTabs({ value, onChange, extra }: { value: string; onChange: (v: "" | "framer" | "webflow") => void; extra?: React.ReactNode }) {
  return (<div className="mk-chips" role="tablist" style={{ margin: "0 0 16px" }}>{extra}
    {([["", "All references"], ["framer", "Framer"], ["webflow", "Webflow"]] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} className={"mk-chip" + (value === v ? " on" : "")} onClick={() => onChange(v)}>{l}</button>)}</div>);
}
