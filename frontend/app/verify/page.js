"use client";
import { useState } from "react";
import { api, inr } from "@/lib/api";
import TreatmentSelect from "@/components/TreatmentSelect";
import Select from "@/components/Select";

export default function Verify() {
  const [f, setF] = useState({ text: "", treatmentId: null, tier: 2, type: "private", quoted: "" });
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");
  const go = async () => {
    setErr("");
    try { setR(await api("/verify-claim", { method: "POST", body: { ...f, quoted: +f.quoted || undefined, tier: +f.tier } })); } catch (e) { setErr(e.message); }
  };
  return (<>
    <h1>Check a quote or health claim</h1>
    <p className="muted">Paste an advertisement, message or quote. We flag misleading claims and prices far from the indicative range.</p>
    <div className="card grid">
      <div><label>Claim / message text</label><textarea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="e.g. 100% guaranteed cure, pay advance today, limited offer" /></div>
      <div className="row">
        <div style={{ flex: 2 }}><label>Treatment quoted (optional)</label><TreatmentSelect value={f.treatmentId} onChange={(v) => setF({ ...f, treatmentId: v })} /></div>
        <div><label>Quoted price ₹</label><input type="number" min="0" value={f.quoted} onChange={(e) => setF({ ...f, quoted: e.target.value })} /></div>
        <div><label>Tier</label><Select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option></Select></div>
        <div><label>Type</label><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="government">Government</option><option value="private">Private</option><option value="corporate">Corporate</option></Select></div>
        <button className="btn" onClick={go} disabled={!f.text.trim() && !(f.treatmentId && f.quoted)}>Check</button></div>
      {err && <p className="err">{err}</p>}
    </div>
    {r && <div className="card mt"><h3>Risk: <span className={`pill ${r.risk}`}>{r.risk}</span></h3>
      {r.flags.length ? <ul>{r.flags.map((x) => <li key={x}>{x}</li>)}</ul> : <p>No red flags found in the text.</p>}
      {r.price && <p>Quoted {inr(r.price.quoted)} vs expected {inr(r.price.expected.low)} – {inr(r.price.expected.high)}: <b>{r.price.verdict}</b></p>}
      <p className="small muted">{r.note}</p></div>}
  </>);
}
