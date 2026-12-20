"use client";
import { useEffect, useState } from "react";
import { api, inr, locate } from "@/lib/api";
import TreatmentSelect from "@/components/TreatmentSelect";
import { typePill, gmaps } from "@/components/Facility";

const W = [["cost", "Low cost"], ["distance", "Nearby"], ["rating", "Rating"], ["access", "Facilities"]];

export default function Compare() {
  const [f, setF] = useState({ treatmentId: null, city: "", room: "semi" });
  const [w, setW] = useState({ cost: 35, distance: 20, rating: 25, access: 20 });
  const [pos, setPos] = useState(null);
  const [cities, setCities] = useState([]);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { api("/cities").then(setCities).catch(() => {}); }, []);

  const go = async () => {
    setErr("");
    try { setRes(await api("/compare", { method: "POST", body: { ...f, ...(pos || {}), weights: w } })); } catch (e) { setErr(e.message); }
  };
  return (<>
    <h1>Compare hospitals for a treatment</h1>
    <div className="card">
      <div className="row">
        <div style={{ flex: 2 }}><label>Treatment / test</label><TreatmentSelect value={f.treatmentId} onChange={(v) => setF({ ...f, treatmentId: v })} /></div>
        <div><label>City</label><select value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">All</option>{cities.map((c) => <option key={c.city}>{c.city}</option>)}</select></div>
        <div><label>Room</label><select value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })}><option value="general">General</option><option value="semi">Semi-private</option><option value="private">Private</option><option value="icu">ICU</option></select></div>
        <button className="btn ghost" onClick={() => locate().then(setPos).catch((e) => setErr(e.message))}>{pos ? "📍 Located" : "📍 My location"}</button>
      </div>
      <h3 className="mt">What matters to you?</h3>
      <div className="row">{W.map(([k, l]) => <div key={k}><label>{l}: {w[k]}</label><input type="range" min="0" max="100" value={w[k]} onChange={(e) => setW({ ...w, [k]: +e.target.value })} /></div>)}
        <button className="btn" onClick={go} disabled={!f.treatmentId}>Compare</button></div>
      {err && <p className="err">{err}</p>}
    </div>
    {res && (!res.results.length ? <p className="mt muted">No matching facilities. Try another city.</p> : <>
      <div className="card mt" style={{ overflowX: "auto" }}>
        <table><thead><tr><th>#</th><th>Facility</th><th>Type</th><th className="r">Est. cost (range)</th><th className="r">Distance</th><th className="r">Rating</th><th>Facilities</th><th className="r">Score</th></tr></thead>
          <tbody>{res.results.map((h, i) => <tr key={h.id}>
            <td>{i + 1}</td><td><a href={gmaps(h)} target="_blank" rel="noreferrer">{h.name}</a><div className="small muted">{h.city}</div></td><td>{typePill(h.type)}</td>
            <td className="r">{inr(h.estimate.low)} – {inr(h.estimate.high)}</td><td className="r">{h.distance_km != null ? `${h.distance_km} km` : "—"}</td><td className="r">⭐ {h.rating}</td>
            <td className="small">{h.emergency && "Emergency · "}{h.accreditation || "—"}</td><td className="r"><b>{h.score}</b></td></tr>)}</tbody></table>
      </div>
      <div className="card mt"><h3>Why we recommend them</h3>{res.results.slice(0, 3).map((h) => <p key={h.id}><b>{h.name}:</b> {h.why}</p>)}
        <p className="small muted">Ranking blends estimated cost, distance, rating and facilities using your weights. Estimates are indicative.</p></div></>)}
  </>);
}
