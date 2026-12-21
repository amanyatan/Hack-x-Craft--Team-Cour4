"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, locate } from "@/lib/api";
import Facility, { mapUrl } from "@/components/Facility";
import TreatmentSelect from "@/components/TreatmentSelect";
import Select from "@/components/Select";

const SPEC = ["General Medicine", "Pediatrics", "Gynecology", "Orthopedics", "Cardiology", "Neurology", "Pulmonology", "Urology", "General Surgery", "Ophthalmology", "ENT", "Dermatology", "Nephrology", "Endocrinology", "Pathology", "Radiology"];

function Discover() {
  const sp = useSearchParams();
  const [f, setF] = useState({ city: "", specialty: sp.get("specialty") || "", kind: "", type: "", maxKm: "", treatmentId: null });
  const [pos, setPos] = useState(null);
  const [cities, setCities] = useState([]);
  const [rows, setRows] = useState([]);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { api("/cities").then(setCities).catch(() => {}); }, []);
  const go = async () => {
    setErr("");
    const qs = new URLSearchParams(Object.entries({ ...f, ...(pos || {}) }).filter(([, v]) => v)).toString();
    try { const r = await api(`/hospitals?${qs}`); setRows(r); setSel(r[0] || null); } catch (e) { setErr(e.message); }
  };
  useEffect(() => { go(); }, [pos]); // eslint-disable-line
  const near = () => locate().then(setPos).catch((e) => setErr(e.message));

  return (<>
    <h1>Find hospitals, clinics & diagnostic centres</h1>
    <div className="card"><div className="row">
      <div><label>City</label><Select value={f.city} onChange={set("city")}><option value="">All cities</option>{cities.map((c) => <option key={c.city}>{c.city}</option>)}</Select></div>
      <div><label>Specialty</label><Select value={f.specialty} onChange={set("specialty")}><option value="">Any</option>{SPEC.map((s) => <option key={s}>{s}</option>)}</Select></div>
      <div><label>Facility</label><Select value={f.kind} onChange={set("kind")}><option value="">Any</option><option value="hospital">Hospital</option><option value="clinic">Clinic</option><option value="diagnostic">Diagnostic centre</option></Select></div>
      <div><label>Type</label><Select value={f.type} onChange={set("type")}><option value="">Any</option><option value="government">Government</option><option value="private">Private</option><option value="corporate">Corporate</option></Select></div>
      <div><label>Within (km)</label><input type="number" min="1" value={f.maxKm} onChange={set("maxKm")} disabled={!pos} placeholder={pos ? "" : "use location"} /></div>
      <div style={{ flex: 2 }}><label>Show cost for</label><TreatmentSelect value={f.treatmentId} onChange={(v) => setF({ ...f, treatmentId: v })} /></div>
      <button className="btn ghost" onClick={near}>{pos ? "📍 Located" : "📍 Use my location"}</button>
      <button className="btn" onClick={go}>Search</button>
    </div>{err && <p className="err">{err}</p>}</div>
    <p className="muted small mt">{rows.length} result(s). Facilities are synthetic demo data.</p>
    <div className="grid g2">
      <div className="grid" style={{ alignContent: "start" }}>{rows.map((h) => <Facility key={h.id} h={h}><button className="btn sm ghost" onClick={() => setSel(h)}>Show map</button></Facility>)}</div>
      <div style={{ position: "sticky", top: 70, alignSelf: "start" }}>{sel && <div className="card"><b>{sel.name}</b><iframe className="map mt" src={mapUrl(sel)} title="map" /></div>}</div>
    </div>
  </>);
}
export default function Page() { return <Suspense><Discover /></Suspense>; }
