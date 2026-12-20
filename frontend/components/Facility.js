"use client";
import { inr } from "@/lib/api";

export const typePill = (t) => <span className={`pill ${t === "government" ? "gov" : t === "corporate" ? "corp" : ""}`}>{t}</span>;
export const mapUrl = (h) => `https://www.openstreetmap.org/export/embed.html?bbox=${h.lng - 0.01}%2C${h.lat - 0.007}%2C${h.lng + 0.01}%2C${h.lat + 0.007}&layer=mapnik&marker=${h.lat}%2C${h.lng}`;
export const gmaps = (h) => `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}`;

export default function Facility({ h, children }) {
  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}>
        <b>{h.name}</b><span>⭐ {h.rating}</span>
      </div>
      <div>{typePill(h.type)}<span className="pill">{h.kind}</span>{h.emergency && <span className="pill high">24x7 emergency</span>}{h.accreditation && <span className="pill ok">{h.accreditation}</span>}</div>
      <p className="small muted">{h.city}{h.distance_km != null && ` · ${h.distance_km} km away`}{h.beds_available != null && ` · ~${h.beds_available} beds (demo)`}</p>
      <p className="small">{h.specialties.slice(0, 6).join(", ")}</p>
      {h.estimate && <p><b>{inr(h.estimate.low)} – {inr(h.estimate.high)}</b> <span className="small muted">indicative</span></p>}
      <p className="small"><a href={gmaps(h)} target="_blank" rel="noreferrer">Open in Maps ↗</a></p>
      {children}
    </div>
  );
}
