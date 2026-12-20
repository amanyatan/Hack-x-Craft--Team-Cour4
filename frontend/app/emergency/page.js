"use client";
import { useEffect, useState } from "react";
import { api, locate } from "@/lib/api";
import Facility from "@/components/Facility";

export default function Emergency() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const load = (pos) => api(`/emergency${pos ? `?lat=${pos.lat}&lng=${pos.lng}` : ""}`).then(setD).catch((e) => setErr(e.message));
  useEffect(() => { locate().then(load).catch(() => load(null)); }, []);
  return (<>
    <div className="alert bad"><h2>🚨 In an emergency, call now</h2>
      <p style={{ fontSize: "1.3rem" }}><a href="tel:108"><b>108</b> Ambulance</a> · <a href="tel:112"><b>112</b> Emergency</a> · <a href="tel:1091">1091 Women</a> · <a href="tel:1098">1098 Child</a></p></div>
    <h2>Nearest 24x7 emergency facilities</h2>
    <p className="muted small">{d?.hospitals?.[0]?.distance_km == null ? "Allow location access to sort by distance." : "Sorted by distance from you."} Bed counts are demo values — always call ahead.</p>
    {err && <p className="err">{err}</p>}
    <div className="grid g2">{d?.hospitals.map((h) => <Facility key={h.id} h={h} />)}</div>
  </>);
}
