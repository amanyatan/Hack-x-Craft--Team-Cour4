"use client";
import { useEffect, useRef, useState } from "react";
import { Crosshair, LocateFixed, MapPin, Square } from "lucide-react";
import { api } from "@/lib/api";

// "Use my location": starts the browser's live position feed and shows, as it updates, where you are (place name, coordinates, accuracy and
// optionally a map). onFix({ lat, lng, accuracy, place }) fires on every real change so the page can use it. Nothing is stored here.
const km = (a, b) => { const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r, x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

export default function LiveLocation({ onFix, map = false, label = "Use my location", startNow = false }) {
  const [state, setState] = useState("idle"); // idle | asking | live | error
  const [pos, setPos] = useState(null);
  const [place, setPlace] = useState(null);
  const [err, setErr] = useState("");
  const watch = useRef(null), looked = useRef(null), cb = useRef(onFix);
  cb.current = onFix;

  const stop = () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); watch.current = null; setState((s) => (s === "live" || s === "asking" ? "idle" : s)); };
  useEffect(() => () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); }, []);

  const lookup = async (p) => {
    if (looked.current && km(looked.current, p) < 0.15) return; // moved less than 150 m: same place name
    looked.current = p;
    try { const pl = await api(`/geo/reverse?lat=${p.lat}&lng=${p.lng}`); setPlace(pl); cb.current?.({ ...p, place: pl }); } catch { /* the coordinates still work without a name */ }
  };
  const start = () => {
    if (!navigator.geolocation) { setErr("This browser cannot share a location."); setState("error"); return; }
    setErr(""); setState("asking");
    watch.current = navigator.geolocation.watchPosition(
      (g) => { const p = { lat: g.coords.latitude, lng: g.coords.longitude, accuracy: Math.round(g.coords.accuracy) }; setPos(p); setState("live"); cb.current?.({ ...p, place }); lookup(p); },
      (e) => { setErr(e.code === 1 ? "Location permission was denied. Allow it in your browser, then try again." : "Could not get your location. Check that location is switched on."); setState("error"); if (watch.current != null) navigator.geolocation.clearWatch(watch.current); watch.current = null; },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  };
  useEffect(() => { if (startNow) start(); }, []); // eslint-disable-line

  return (
    <div className="ll">
      {state === "idle" || state === "error" ? <button type="button" className="btn ll-btn" onClick={start}><LocateFixed size={17} style={{ verticalAlign: "-3px" }} /> {label}</button>
        : <button type="button" className="btn ghost ll-btn" onClick={stop}><Square size={14} style={{ verticalAlign: "-2px" }} /> Stop sharing</button>}
      {err && <p className="err small" style={{ margin: ".4rem 0 0" }}>{err}</p>}
      {state === "asking" && <p className="small muted" style={{ margin: ".4rem 0 0" }}>Allow location in the browser pop-up…</p>}
      {pos && state === "live" && <div className="ll-box">
        <div className="ll-live"><i /> Live</div>
        <div className="ll-place"><MapPin size={18} /><div><b>{place?.area || place?.city || "Finding the place name…"}</b>
          <span className="small muted" style={{ display: "block" }}>{place ? [place.city, place.district !== place.city ? place.district : "", place.state, place.postcode].filter(Boolean).join(", ") : ""}</span></div></div>
        <div className="small muted"><Crosshair size={12} style={{ verticalAlign: "-1px" }} /> {pos.lat.toFixed(5)}, {pos.lng.toFixed(5)} · accurate to about {pos.accuracy} m</div>
        {map && <iframe className="map ll-map" title="Your location" src={`https://www.openstreetmap.org/export/embed.html?bbox=${pos.lng - 0.006}%2C${pos.lat - 0.004}%2C${pos.lng + 0.006}%2C${pos.lat + 0.004}&layer=mapnik&marker=${pos.lat}%2C${pos.lng}`} />}
      </div>}
    </div>);
}
