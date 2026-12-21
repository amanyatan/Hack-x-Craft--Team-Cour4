"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";

// A comma-separated string shown as removable chips, with one-tap suggestions and a box to add your own.
const parse = (v) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
export default function ChipInput({ value, onChange, suggestions = [], placeholder = "Add another", disabled }) {
  const [txt, setTxt] = useState("");
  const items = parse(value), has = (t) => items.some((x) => x.toLowerCase() === t.toLowerCase());
  const set = (arr) => onChange(arr.join(", "));
  const add = (t) => { const v = t.trim(); if (v && !has(v)) set([...items, v]); setTxt(""); };
  return (
    <div className="chipin">
      {items.length > 0 && <div className="chipin-list">{items.map((t) => <span key={t} className="chipin-chip">{t}<button type="button" disabled={disabled} onClick={() => set(items.filter((x) => x !== t))} aria-label={`Remove ${t}`}><X size={13} /></button></span>)}</div>}
      <div className="chipin-sug">{suggestions.filter((t) => !has(t)).map((t) => <button key={t} type="button" disabled={disabled} className="chip" onClick={() => add(t)}><Plus size={12} style={{ verticalAlign: "-1px" }} /> {t}</button>)}</div>
      <div className="chipin-add"><input value={txt} disabled={disabled} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(txt); } }} placeholder={placeholder} />
        <button type="button" className="btn sm ghost" disabled={disabled || !txt.trim()} onClick={() => add(txt)}>Add</button></div>
    </div>);
}
