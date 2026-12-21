"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Select from "@/components/Select";

export default function TreatmentSelect({ value, onChange }) {
  const [list, setList] = useState([]);
  useEffect(() => { api("/treatments").then(setList).catch(() => {}); }, []);
  const groups = list.reduce((a, t) => ((a[t.category] ||= []).push(t), a), {});
  return (
    <Select value={value || ""} onChange={(e) => onChange(+e.target.value || null)}>
      <option value="">Choose…</option>
      {Object.entries(groups).map(([c, ts]) => <optgroup key={c} label={c}>{ts.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
    </Select>
  );
}
