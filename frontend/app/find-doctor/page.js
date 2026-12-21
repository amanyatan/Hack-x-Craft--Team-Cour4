"use client";
import { useEffect, useState } from "react";
import { Phone, Navigation, Star, Clock, CalendarPlus, Newspaper, Flame, BarChart3, Users, MapPin } from "lucide-react";
import { api, inr, locate } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import { typePill, gmaps } from "@/components/Facility";
import BookingModal from "@/components/BookingModal";
import Select from "@/components/Select";

const SORTS = [["nearest", "Nearest"], ["cheapest", "Cheapest"], ["earliest", "Earliest slot"], ["rating", "Top rated"], ["popular", "Most booked"]];
const TYPES = [["", "Any"], ["government", "Government hospital"], ["private", "Private clinic / hospital"], ["corporate", "Corporate hospital"], ["clinic", "Small clinic"]];
const pad = (n) => String(n).padStart(2, "0");
const day = (iso) => { const d = new Date(iso), t = new Date(), n = new Date(Date.now() + 864e5); return d.toDateString() === t.toDateString() ? "Today" : d.toDateString() === n.toDateString() ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }); };
const hm = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const when = (iso) => `${day(iso)} ${hm(iso)}`;
const ago = (d) => { const n = Math.max(1, Math.round((Date.now() - +new Date(d)) / 864e5)); return n === 1 ? "yesterday" : `${n} days ago`; };

function Bars({ title, hint, rows, color = "var(--pri)", fmt = (v) => v }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="card">
      <b>{title}</b>{hint && <div className="small muted">{hint}</div>}
      <div style={{ marginTop: ".6rem", display: "grid", gap: ".4rem" }}>{rows.map((r) => (
        <div key={r.label} style={{ display: "grid", gridTemplateColumns: "minmax(70px,32%) 1fr auto", gap: ".5rem", alignItems: "center", fontSize: ".82rem" }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
          <div style={{ background: "var(--line)", borderRadius: 6, height: 13 }}><div style={{ width: `${(r.value / max) * 100}%`, height: "100%", background: color, borderRadius: 6 }} /></div>
          <span style={{ minWidth: 40, textAlign: "right" }}>{fmt(r.value)}</span>
        </div>))}</div>
    </div>);
}

function Newsletter({ n }) {
  if (!n) return <p className="small muted">No news</p>;
  return (
    <div>
      <span className={`pill ${n.sentiment === "negative" ? "high" : "ok"}`}>{n.sentiment === "negative" ? "Negative" : "Positive"}</span>
      {n.viral && <span className="pill medium"><Flame size={11} style={{ verticalAlign: "-1px" }} /> Viral · {n.shares} shares</span>}
      {!n.viral && <span className="small muted">{n.shares} shares · </span>}
      <span className="small muted">{n.source} · {ago(n.published_at)}</span>
      <div style={{ fontWeight: 600, fontSize: ".9rem" }}>{n.title}</div>
      <div className="small muted">{n.summary}</div>
    </div>);
}

export default function FindDoctor() {
  const user = useRequireAuth();
  const [opts, setOpts] = useState({ specialties: [] });
  const [f, setF] = useState({ mode: "me", place: "", specialty: "", type: "", maxKm: 10, maxFee: "", today: false, sort: "nearest" });
  const [res, setRes] = useState(null);
  const [tab, setTab] = useState("doctors");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [book, setBook] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  useEffect(() => { api("/find-doctors/options").then(setOpts).catch(() => {}); }, []);

  const go = async (over = {}) => {
    const v = { ...f, ...over }; setErr(""); setBusy(true);
    try {
      const qs = new URLSearchParams();
      if (v.mode === "me") { const p = await locate(); qs.set("lat", p.lat); qs.set("lng", p.lng); qs.set("place", "your location"); } else qs.set("place", v.place || "Bhopal");
      for (const k of ["specialty", "type", "maxKm", "maxFee", "sort"]) if (v[k]) qs.set(k, v[k]);
      if (v.today) qs.set("today", "1");
      setRes(await api(`/find-doctors?${qs}`));
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const resort = (sort) => { setF({ ...f, sort }); if (res) go({ sort }); };
  if (!user) return null;
  const A = res?.analytics, D = res?.doctors || [];
  const clinic = (d) => ({ name: `${d.name} · ${d.facility.name}`, specialty: d.specialty, phone: d.facility.phone, address: d.facility.address, lat: d.facility.lat, lng: d.facility.lng });

  return (<>
    <h1>Find my doctor</h1>
    <p className="muted">Search doctors by place and specialty and see distance, fees, next available time and bookings. <b>Demo mode:</b> doctors, phone numbers, fees and slots are generated sample data and work for any location.</p>

    <div className="card">
      <div className="grid g3">
        <div>
          <label>Where?</label>
          <Select value={f.mode} onChange={set("mode")}><option value="me">Near my location</option><option value="place">A city or area I type</option></Select>
          {f.mode === "place" && <input style={{ marginTop: ".3rem" }} placeholder="e.g. Bhopal, Arera Colony Bhopal, Nagpur" value={f.place} onChange={set("place")} />}
        </div>
        <div><label>Doctor type</label><Select value={f.specialty} onChange={set("specialty")}><option value="">Any specialty</option>{opts.specialties.map((s) => <option key={s}>{s}</option>)}</Select></div>
        <div><label>Hospital type</label><Select value={f.type} onChange={set("type")}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></div>
        <div><label>Within (km)</label><Select value={f.maxKm} onChange={set("maxKm")}>{[2, 5, 10, 25, 50].map((k) => <option key={k} value={k}>{k} km</option>)}</Select></div>
        <div><label>Max fee (₹)</label><input type="number" min="0" placeholder="No limit" value={f.maxFee} onChange={set("maxFee")} /></div>
        <div style={{ display: "flex", alignItems: "flex-end" }}><label style={{ display: "flex", gap: ".4rem", alignItems: "center", fontWeight: 400 }}><input type="checkbox" style={{ width: "auto" }} checked={f.today} onChange={set("today")} /> Available today</label></div>
      </div>
      <div className="row mt"><button className="btn" onClick={() => go()} disabled={busy}>{busy ? "Searching…" : "Find doctors"}</button></div>
      {err && <p className="err">{err}</p>}
    </div>

    {res && <>
      <p className="small muted mt"><MapPin size={12} style={{ verticalAlign: "-1px" }} /> {res.count} doctors near <b>{res.location.label}</b>{res.location.found === false && " (place not found, showing Bhopal)"} · all data is sample data.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: ".8rem", alignItems: "center", justifyContent: "space-between" }}>
      <div className="row seg">
        {[["doctors", "Doctors", Users], ["analytics", "Booking analytics", BarChart3], ["news", "News and newsletters", Newspaper]].map(([k, l, Icon]) => (
          <button key={k} className={`btn sm ${tab === k ? "" : "ghost"}`} style={{ flex: "0 0 auto" }} onClick={() => setTab(k)}><Icon size={13} style={{ verticalAlign: "-2px" }} /> {l}</button>))}
      </div>
        {tab === "doctors" && <span className="small" style={{ display: "inline-flex", alignItems: "center", gap: ".5rem" }}>Sort: <Select style={{ width: 170 }} value={f.sort} onChange={(e) => resort(e.target.value)}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></span>}
      </div>

      {tab === "doctors" && <div className="grid mt" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(310px,1fr))" }}>{D.map((d) => (
        <div key={d.id} className="card">
          <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}>
            <div><h3 style={{ margin: 0 }}>{d.name}</h3><div className="small muted">{d.qualification} · {d.experience_years} yrs · {d.languages.join(", ")}</div></div>
            <div className="center"><div style={{ fontWeight: 700 }}><Star size={13} fill="#d4a017" color="#d4a017" style={{ verticalAlign: "-2px" }} /> {d.rating}</div><div className="small muted">{d.reviews} reviews</div></div>
          </div>
          <div><span className="pill">{d.specialty}</span>{typePill(d.facility.type === "clinic" ? "private" : d.facility.type)}{d.available_today && <span className="pill ok">Available today</span>}</div>
          <p className="small" style={{ margin: ".4rem 0" }}><b>{d.facility.name}</b><br /><MapPin size={12} style={{ verticalAlign: "-2px" }} /> {d.facility.address} · <b>{d.distance_km} km</b><br />
            <Phone size={12} style={{ verticalAlign: "-2px" }} /> {d.facility.phone} <span className="pill">mock number</span></p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: ".5rem" }}>
            <div><div className="small muted">Consultation fee</div><b>{inr(d.fee)}</b></div>
            <div><div className="small muted">Estimated visit cost</div><b>{inr(d.estimated_cost.low)} – {inr(d.estimated_cost.high)}</b></div>
            <div><div className="small muted"><Clock size={12} style={{ verticalAlign: "-2px" }} /> Next available</div><b>{when(d.next_available)}</b></div>
            <div><div className="small muted">Bookings (30 days)</div><b>{d.bookings_30d}</b> <span className="small muted">({d.avg_bookings_per_day}/day)</span></div>
          </div>
          <div style={{ marginTop: ".5rem" }}><div className="small muted">Pick a slot</div>
            {d.slots.map((s) => <button key={s} className="btn sm ghost" style={{ margin: ".15rem .25rem .15rem 0" }} onClick={() => setBook({ d, s })}>{day(s) === "Today" || day(s) === "Tomorrow" ? `${day(s)} ` : `${day(s)}, `}{hm(s)}</button>)}</div>
          <div className="small" style={{ marginTop: ".5rem", borderTop: "1px solid var(--line)", paddingTop: ".4rem" }}><b>Latest news</b> <Newsletter n={d.news} /></div>
          <div className="row" style={{ marginTop: ".5rem" }}>
            <button className="btn sm" onClick={() => setBook({ d, s: d.next_available })}><CalendarPlus size={13} style={{ verticalAlign: "-2px" }} /> Book appointment</button>
            <a className="btn sm ghost" href={gmaps(d.facility)} target="_blank" rel="noreferrer"><Navigation size={13} style={{ verticalAlign: "-2px" }} /> Directions</a>
          </div>
        </div>))}</div>}

      {tab === "analytics" && A && <div className="mt">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: "1rem" }}>
          {[["Bookings, last 30 days", A.total_bookings_30d], ["Average per doctor per day", A.avg_per_doctor_per_day], ["Average per doctor (30 days)", A.avg_per_doctor_30d], ["Busiest day", A.busiest_day], ["Busiest hour", A.busiest_hour], ["Average fee", inr(A.fee.avg)]].map(([l, v]) => (
            <div key={l} className="card center"><div className="small muted">{l}</div><div style={{ fontSize: "1.4rem", fontWeight: 700 }}>{v}</div></div>))}
        </div>
        <div className="grid mt" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(330px,1fr))" }}>
          <Bars title="Bookings by weekday" hint="Which days are busiest in this area." rows={A.by_weekday} />
          <Bars title="Bookings by hour" hint="When patients usually book." rows={A.by_hour} color="#2a6fdb" />
          <Bars title="Average bookings by specialty" hint="Per doctor, last 30 days." rows={A.by_specialty} color="#8e44ad" />
          <Bars title="Most booked doctors" rows={A.top_doctors} color="#d9822b" />
        </div>
        <p className="small muted mt">Sample analytics. With real data this would come from your appointment system.</p>
      </div>}

      {tab === "news" && <div className="mt">
        <p className="small muted">Latest newsletter or news for each clinic or hospital, and whether it went viral. &quot;No news&quot; means nothing recent was found. Sample data.</p>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))" }}>
          {[...new Map(D.map((d) => [d.facility.name, d])).values()].map((d) => <div key={d.facility.name} className="card"><b>{d.facility.name}</b><div className="small muted">{d.facility.address}</div><div style={{ marginTop: ".4rem" }}><Newsletter n={d.news} /></div></div>)}
        </div>
      </div>}
      <p className="small muted mt">Doctors and numbers shown here are sample data for the demo, not real people. Not medical advice.</p>
    </>}

    {book && <BookingModal clinic={clinic(book.d)} concern={book.d.specialty} defaultName={user?.name}
      defaultDate={`${new Date(book.s).getFullYear()}-${pad(new Date(book.s).getMonth() + 1)}-${pad(new Date(book.s).getDate())}`}
      defaultTime={`${pad(new Date(book.s).getHours())}:${pad(new Date(book.s).getMinutes())}`} onClose={() => setBook(null)} />}
  </>);
}
