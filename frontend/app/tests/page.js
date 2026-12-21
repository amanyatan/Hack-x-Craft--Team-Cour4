"use client";
import { useEffect, useMemo, useState } from "react";
import { FlaskConical, MapPin, Phone, Clock, Home, Search, Save, Wallet, Navigation, Trophy } from "lucide-react";
import Link from "next/link";
import { api, inr, locate } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import { typePill, gmaps } from "@/components/Facility";
import Select from "@/components/Select";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function Tests() {
  const user = useRequireAuth();
  const [catalog, setCatalog] = useState([]);
  const [plan, setPlan] = useState({}); // testId -> times per month
  const [search, setSearch] = useState("");
  const [f, setF] = useState({ mode: "place", place: "Bhopal", type: "any", maxKm: 15, sort: "price" });
  const [res, setRes] = useState(null);
  const [yearly, setYearly] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!user) return;
    api("/tests").then(setCatalog).catch((e) => setErr(e.message));
    api("/test-plan").then((p) => setPlan(Object.fromEntries(p.map((x) => [x.treatment_id, x.times_per_month])))).catch(() => {});
  }, [user]);

  const chosen = useMemo(() => catalog.filter((t) => plan[t.id]), [catalog, plan]);
  const shown = catalog.filter((t) => t.name.toLowerCase().includes(search.toLowerCase()));
  const toggle = (id) => setPlan((p) => { const n = { ...p }; n[id] ? delete n[id] : (n[id] = 1); return n; });
  const times = (id, v) => setPlan((p) => ({ ...p, [id]: Math.max(1, Math.min(31, +v || 1)) }));

  const find = async () => {
    if (!chosen.length) return setErr("Select at least one test");
    setErr(""); setMsg(""); setBusy(true);
    try {
      const qs = new URLSearchParams({ tests: chosen.map((t) => t.id).join(","), type: f.type, maxKm: f.maxKm, sort: f.sort });
      if (f.mode === "me") { const p = await locate(); qs.set("lat", p.lat); qs.set("lng", p.lng); } else qs.set("place", f.place || "Bhopal");
      setRes(await api(`/test-clinics?${qs}`));
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const savePlan = async () => {
    setErr(""); setMsg("");
    try { await api("/test-plan", { method: "PUT", body: { items: chosen.map((t) => ({ treatment_id: t.id, times_per_month: plan[t.id] })) } }); setMsg("Saved your monthly test plan."); } catch (e) { setErr(e.message); }
  };
  const monthly = (c) => chosen.reduce((s, t) => s + (c.prices[t.id] || 0) * plan[t.id], 0);
  const mult = yearly ? 12 : 1;
  const full = (res?.clinics || []).filter((c) => c.offered === chosen.length);
  const ranked = [...full].sort((a, b) => monthly(a) - monthly(b));
  const avg = ranked.length ? ranked.reduce((s, c) => s + monthly(c), 0) / ranked.length : 0;
  const cheapest = ranked[0], cheapestGov = ranked.find((c) => c.type === "government"), cheapestPvt = ranked.find((c) => c.type === "private");
  const maxM = Math.max(...ranked.map(monthly), 1);

  const logVisit = async (c) => {
    if (!confirm(`Add ${chosen.length} test(s) from ${c.name} to today's medical expenses?`)) return;
    setErr(""); setMsg("");
    try {
      for (const t of chosen) await api("/expenses", { method: "POST", body: { spent_on: today(), category: "test", title: t.name, hospital: c.name, amount: c.prices[t.id] } });
      setMsg(`Added to your expenses for today. See the Medical expenses calendar.`);
    } catch (e) { setErr(e.message); }
  };

  if (!user) return null;
  return (<>
    <h1><FlaskConical size={26} style={{ verticalAlign: "-4px" }} /> Tests and monthly budget</h1>
    <p className="muted">Choose the tests you need each month, compare prices at local government and private clinics and labs, and see your monthly budget. <b>Demo mode:</b> clinics, numbers and prices are generated sample data for any location.</p>

    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
      <div className="card">
        <b>1. Your tests</b>
        <div style={{ position: "relative", margin: ".5rem 0" }}><Search size={14} style={{ position: "absolute", left: 10, top: 12, color: "var(--mut)" }} /><input style={{ paddingLeft: 30 }} placeholder="Search tests (CBC, thyroid, MRI…)" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div style={{ maxHeight: 300, overflowY: "auto", display: "grid", gap: ".2rem" }}>
          {shown.map((t) => (
            <label key={t.id} style={{ display: "flex", alignItems: "center", gap: ".5rem", fontWeight: 400, padding: ".25rem .3rem", borderRadius: 8, background: plan[t.id] ? "rgba(11,122,117,.08)" : "transparent" }}>
              <input type="checkbox" style={{ width: "auto" }} checked={!!plan[t.id]} onChange={() => toggle(t.id)} />
              <span style={{ flex: 1 }}>{t.name}<span className="small muted"> · about {inr(t.base_cost)}</span></span>
              {plan[t.id] && <span className="small" onClick={(e) => e.preventDefault()}><input type="number" min="1" max="31" style={{ width: 56, padding: ".2rem" }} value={plan[t.id]} onChange={(e) => times(t.id, e.target.value)} aria-label={`${t.name} times per month`} /> /month</span>}
            </label>))}
        </div>
        <div className="row mt" style={{ alignItems: "center" }}><span className="small muted" style={{ flex: "1 1 auto" }}>{chosen.length} selected</span><button className="btn ghost" onClick={savePlan} disabled={!chosen.length}><Save size={14} style={{ verticalAlign: "-2px" }} /> Save my plan</button></div>
      </div>

      <div className="card">
        <b>2. Where and what kind of clinic?</b>
        <div className="grid g2 mt" style={{ gap: ".6rem" }}>
          <div><label>Location</label><Select value={f.mode} onChange={set("mode")}><option value="place">A city or area I type</option><option value="me">Near my location</option></Select>
            {f.mode === "place" && <input style={{ marginTop: ".3rem" }} value={f.place} onChange={set("place")} placeholder="e.g. Bhopal, Indore, Arera Colony" />}</div>
          <div><label>Clinic type</label><Select value={f.type} onChange={set("type")}><option value="any">Government and private</option><option value="government">Government only</option><option value="private">Private only</option></Select></div>
          <div><label>Within</label><Select value={f.maxKm} onChange={set("maxKm")}>{[3, 5, 10, 15, 25].map((k) => <option key={k} value={k}>{k} km</option>)}</Select></div>
          <div><label>Sort by</label><Select value={f.sort} onChange={set("sort")}><option value="price">Lowest price</option><option value="nearest">Nearest</option><option value="rating">Top rated</option></Select></div>
        </div>
        <div className="row mt"><button className="btn" onClick={find} disabled={busy || !chosen.length}>{busy ? "Searching…" : "Find clinics and compare prices"}</button></div>
        {err && <p className="err">{err}</p>}{msg && <p className="small" style={{ color: "var(--ok)" }}>{msg} <Link href="/expenses">Open expenses</Link></p>}
      </div>
    </div>

    {res && <>
      <p className="small muted mt"><MapPin size={12} style={{ verticalAlign: "-1px" }} /> {res.count} clinics and labs near <b>{res.location.label}</b>{res.location.found === false && " (place not found, showing Bhopal)"}. {ranked.length} offer all {chosen.length} of your tests.</p>

      {ranked.length > 0 ? <>
        <div className="row" style={{ alignItems: "center" }}><h2 style={{ margin: 0, flex: "1 1 auto" }}>Your {yearly ? "yearly" : "monthly"} test budget</h2>
          <button className={`btn sm ${yearly ? "ghost" : ""}`} style={{ flex: "0 0 auto" }} onClick={() => setYearly(false)}>Per month</button><button className={`btn sm ${yearly ? "" : "ghost"}`} style={{ flex: "0 0 auto" }} onClick={() => setYearly(true)}>Per year</button></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: "1rem" }} className="mt">
          {[["Cheapest overall", cheapest], ["Cheapest government", cheapestGov], ["Cheapest private", cheapestPvt]].map(([l, c]) => (
            <div key={l} className="card"><div className="small muted">{l}</div>{c ? <><div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--pri)" }}>{inr(monthly(c) * mult)}</div><div className="small">{c.name}</div></> : <div className="muted">None offers all your tests</div>}</div>))}
          <div className="card"><div className="small muted">Average of all</div><div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{inr(avg * mult)}</div>{cheapest && <div className="small" style={{ color: "var(--ok)" }}>Cheapest saves {inr((avg - monthly(cheapest)) * mult)}</div>}</div>
        </div>
      </> : <p className="mt muted">No clinic here offers all your selected tests. Try a bigger radius, both clinic types, or fewer tests. Partial matches are listed below.</p>}

      <div className="grid mt" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(310px,1fr))" }}>
        {res.clinics.map((c) => { const m = monthly(c) * mult, ok = c.offered === chosen.length, best = cheapest && c.id === cheapest.id; return (
          <div key={c.id} className="card" style={{ borderTop: best ? "4px solid #d4a017" : undefined }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}>
              <div><b>{c.name}</b><div>{best && <span className="pill" style={{ background: "#d4a017", color: "#fff" }}><Trophy size={11} style={{ verticalAlign: "-1px" }} /> Lowest price</span>}{typePill(c.type)}{c.kind !== c.type && <span className="pill">{c.kind}</span>}{c.home_collection && <span className="pill ok"><Home size={11} style={{ verticalAlign: "-1px" }} /> Home collection</span>}</div></div>
              <div className="center"><div style={{ fontSize: "1.3rem", fontWeight: 700, color: "var(--pri)" }}>{ok ? inr(m) : "—"}</div><div className="small muted">{yearly ? "per year" : "per month"}</div></div>
            </div>
            <p className="small" style={{ margin: ".4rem 0" }}><MapPin size={12} style={{ verticalAlign: "-2px" }} /> {c.address} · <b>{c.distance_km} km</b> · ⭐ {c.rating}<br />
              <Clock size={12} style={{ verticalAlign: "-2px" }} /> {c.hours} · reports: {c.report_time}<br />
              <Phone size={12} style={{ verticalAlign: "-2px" }} /> {c.phone} <span className="pill">mock number</span></p>
            <table style={{ fontSize: ".85rem" }}><tbody>{chosen.map((t) => <tr key={t.id}><td>{t.name}{plan[t.id] > 1 && <span className="muted"> ×{plan[t.id]}</span>}</td><td className="r">{c.prices[t.id] != null ? inr(c.prices[t.id]) : <span className="muted">not offered</span>}</td></tr>)}</tbody></table>
            <div className="row" style={{ marginTop: ".5rem" }}>
              <button className="btn sm" disabled={!ok} onClick={() => logVisit(c)}><Wallet size={13} style={{ verticalAlign: "-2px" }} /> Log in my expenses</button>
              <a className="btn sm ghost" href={gmaps(c)} target="_blank" rel="noreferrer"><Navigation size={13} style={{ verticalAlign: "-2px" }} /> Directions</a>
            </div>
          </div>); })}
      </div>

      {ranked.length > 1 && <div className="card mt"><b>Monthly cost by clinic</b><div className="small muted">Clinics that offer all your tests. Shorter bar = cheaper.</div>
        <div style={{ marginTop: ".6rem", display: "grid", gap: ".4rem" }}>{ranked.map((c) => (
          <div key={c.id} style={{ display: "grid", gridTemplateColumns: "minmax(120px,36%) 1fr auto", gap: ".5rem", alignItems: "center", fontSize: ".82rem" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
            <div style={{ background: "var(--line)", borderRadius: 6, height: 13 }}><div style={{ width: `${(monthly(c) / maxM) * 100}%`, height: "100%", borderRadius: 6, background: c.type === "government" ? "#2a6fdb" : "#8e44ad" }} /></div>
            <span>{inr(monthly(c))}</span></div>))}</div>
        <div className="small" style={{ marginTop: ".5rem" }}><span style={{ color: "#2a6fdb" }}>●</span> Government <span style={{ color: "#8e44ad", marginLeft: ".7rem" }}>●</span> Private</div></div>}
      <p className="small muted mt">Prices are indicative sample data. Call the clinic to confirm the price, fasting rules and timing before you go.</p>
    </>}
  </>);
}
