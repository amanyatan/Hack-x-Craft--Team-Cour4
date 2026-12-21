"use client";
import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Navigation, Trophy, TrendingUp, Newspaper, AlertTriangle, BedDouble, SlidersHorizontal, Crosshair } from "lucide-react";
import { api, inr, locate } from "@/lib/api";
import { typePill, gmaps } from "@/components/Facility";

const PRESETS = {
  balanced: ["Balanced", { cost: 22, distance: 13, rating: 13, access: 10, outcomes: 25, experience: 10, reputation: 7 }],
  outcomes: ["Best outcomes", { cost: 8, distance: 5, rating: 12, access: 10, outcomes: 45, experience: 15, reputation: 5 }],
  cost: ["Lowest cost", { cost: 55, distance: 10, rating: 8, access: 5, outcomes: 12, experience: 5, reputation: 5 }],
  near: ["Nearest", { cost: 12, distance: 50, rating: 8, access: 8, outcomes: 12, experience: 5, reputation: 5 }],
  exp: ["Most experienced", { cost: 8, distance: 7, rating: 10, access: 10, outcomes: 20, experience: 40, reputation: 5 }],
};
const WLABEL = { cost: "Low cost", distance: "Nearby", rating: "Rating", access: "Facilities", outcomes: "Outcomes", experience: "Experience (case volume)", reputation: "Recent news / reputation" };
const QUICK = [["Cancer", /cancer|chemo|radio/i], ["Heart", /angioplasty|bypass|cardio/i], ["Knee", /knee/i], ["Kidney", /kidney|dialysis/i], ["Delivery", /delivery/i], ["Stroke", /stroke/i]];
const ROOMS = [["general", "General ward"], ["semi", "Semi-private"], ["private", "Private room"], ["icu", "ICU"]];
const RANK = [["Best", "#d4a017"], ["2nd best", "#8a98a6"], ["3rd best", "#b87333"]];
const COLORS = ["#0b7a75", "#2a6fdb", "#d9822b", "#8e44ad", "#c0392b", "#16a085", "#7f8c8d", "#e67e22", "#2c3e50", "#27ae60"];
const short = (n) => n.replace(" (demo)", "").replace("Multispeciality ", "").replace(" Institute", " Inst.").slice(0, 34);

/* ---------- tiny SVG/CSS charts (no chart library) ---------- */
function Bars({ title, rows, fmt = (v) => v, hint, color }) {
  const max = Math.max(...rows.map((r) => r.v), 1);
  return (
    <div className="card">
      <b>{title}</b>{hint && <div className="small muted">{hint}</div>}
      <div style={{ marginTop: ".6rem", display: "grid", gap: ".45rem" }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(120px,40%) 1fr auto", gap: ".5rem", alignItems: "center", fontSize: ".82rem" }}>
            <span title={r.name} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: r.top ? 700 : 400 }}>{r.name}</span>
            <div style={{ background: "var(--line)", borderRadius: 6, height: 14 }}><div style={{ width: `${(r.v / max) * 100}%`, height: "100%", background: color || r.c, borderRadius: 6, opacity: r.top ? 1 : 0.7 }} /></div>
            <span style={{ minWidth: 64, textAlign: "right" }}>{fmt(r.v)}</span>
          </div>))}
      </div>
    </div>);
}

function Trend({ items }) {
  const W = 420, H = 170, P = 28, months = ["-5m", "-4m", "-3m", "-2m", "-1m", "Now"];
  const all = items.flatMap((h) => h.stats?.monthly || []), max = Math.max(...all, 1), min = Math.min(...all, max);
  const x = (i) => P + (i * (W - P * 2)) / 5, y = (v) => H - P - ((v - min) / (max - min || 1)) * (H - P * 2);
  return (
    <div className="card">
      <b>Monthly cases, last 6 months</b><div className="small muted">Top 3 hospitals. A rising line means the hospital is handling more of these cases.</div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", marginTop: ".4rem" }} role="img" aria-label="Monthly case volume line chart">
        {[0, 0.5, 1].map((t) => <g key={t}><line x1={P} x2={W - P} y1={H - P - t * (H - P * 2)} y2={H - P - t * (H - P * 2)} stroke="var(--line)" /><text x={2} y={H - P - t * (H - P * 2) + 4} fontSize="9" fill="var(--mut)">{Math.round(min + t * (max - min))}</text></g>)}
        {months.map((m, i) => <text key={m} x={x(i)} y={H - 8} fontSize="9" textAnchor="middle" fill="var(--mut)">{m}</text>)}
        {items.map((h, k) => h.stats && <g key={h.id}>
          <polyline fill="none" stroke={COLORS[k]} strokeWidth="2.5" points={h.stats.monthly.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
          {h.stats.monthly.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3" fill={COLORS[k]} />)}</g>)}
      </svg>
      <div className="small">{items.map((h, k) => <span key={h.id} style={{ marginRight: ".8rem" }}><span style={{ color: COLORS[k] }}>●</span> {short(h.name)}</span>)}</div>
    </div>);
}

function ScoreBreakdown({ items, w }) {
  const sum = Object.values(w).reduce((a, b) => a + +b, 0) || 1, keys = Object.keys(WLABEL);
  const col = { cost: "#2a6fdb", distance: "#16a085", rating: "#d4a017", access: "#8e44ad", outcomes: "#0b7a75", experience: "#d9822b", reputation: "#c0392b" };
  return (
    <div className="card">
      <b>Why they ranked this way</b><div className="small muted">Each bar is the hospital&apos;s score; the colours show which factors earned the points (weighted by your priorities).</div>
      <div style={{ marginTop: ".6rem", display: "grid", gap: ".5rem" }}>
        {items.map((h) => (
          <div key={h.id} style={{ display: "grid", gridTemplateColumns: "minmax(120px,36%) 1fr 34px", gap: ".5rem", alignItems: "center", fontSize: ".82rem" }}>
            <span title={h.name} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>#{h.rank} {short(h.name)}</span>
            <div style={{ display: "flex", height: 16, borderRadius: 6, overflow: "hidden", background: "var(--line)" }}>
              {keys.map((k) => <div key={k} title={`${WLABEL[k]}: ${Math.round(((w[k] ?? 0) / sum) * h.parts[k] * 100)} pts`} style={{ width: `${((w[k] ?? 0) / sum) * h.parts[k] * 100}%`, background: col[k] }} />)}
            </div>
            <b>{h.score}</b>
          </div>))}
      </div>
      <div className="small" style={{ marginTop: ".6rem" }}>{keys.map((k) => <span key={k} style={{ marginRight: ".7rem", display: "inline-block" }}><span style={{ color: col[k] }}>■</span> {WLABEL[k].split(" (")[0]}</span>)}</div>
    </div>);
}

const sentPill = { positive: ["ok", "Positive"], negative: ["high", "Negative"], neutral: ["", "Neutral"] };
const ago = (d) => { const n = Math.max(0, Math.round((Date.now() - +new Date(d)) / 864e5)); return n === 0 ? "today" : n === 1 ? "1 day ago" : `${n} days ago`; };

function News({ list }) {
  if (!list?.length) return <p className="small muted">No recent news found.</p>;
  return list.map((n, i) => (
    <div key={i} style={{ padding: ".4rem 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
      <span className={`pill ${sentPill[n.sentiment][0]}`}>{sentPill[n.sentiment][1]}</span>
      <span className="small muted">{n.source} · {ago(n.published_at)}</span>
      <div style={{ fontWeight: 600, fontSize: ".9rem" }}>{n.title}</div>
      <div className="small muted">{n.summary}</div>
    </div>));
}

function HospitalCard({ h, room, lat }) {
  const st = h.stats, rk = RANK[h.rank - 1];
  const cut = Date.now() - 60 * 864e5, bad = h.news.filter((n) => n.sentiment === "negative" && +new Date(n.published_at) > cut).length;
  return (
    <div className="card" style={{ borderTop: `4px solid ${rk ? rk[1] : "var(--line)"}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: ".6rem", alignItems: "flex-start" }}>
        <div>
          {rk ? <span className="pill" style={{ background: rk[1], color: "#fff" }}><Trophy size={11} style={{ verticalAlign: "-1px" }} /> {rk[0]}</span> : <span className="pill">#{h.rank}</span>}
          <h3 style={{ margin: ".3rem 0 0" }}>{h.name.replace(" (demo)", "")}</h3>
          <div>{typePill(h.type)}{h.accreditation && <span className="pill ok">{h.accreditation}</span>}{h.emergency && <span className="pill high">24x7 emergency</span>}</div>
        </div>
        <div className="center"><div style={{ fontSize: "1.7rem", fontWeight: 700, color: "var(--pri)" }}>{h.score}</div><div className="small muted">score /100</div></div>
      </div>
      <p className="small" style={{ margin: ".5rem 0" }}><MapPin size={13} style={{ verticalAlign: "-2px" }} /> {h.address || h.city}{h.distance_km != null && ` · ${h.distance_km} km away`}<br />
        <Phone size={13} style={{ verticalAlign: "-2px" }} /> {h.phone ? <a href={`tel:${h.phone}`}>{h.phone}</a> : <span className="muted">not listed (demo data)</span>}</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: ".5rem", margin: ".5rem 0" }}>
        <div><div className="small muted">Estimated cost ({room})</div><b>{inr(h.estimate.low)} – {inr(h.estimate.high)}</b></div>
        <div><div className="small muted">Success rate</div><b>{st ? `${st.success_rate}%` : "n/a"}</b></div>
        <div><div className="small muted">Cases / year</div><b>{st ? st.annual_cases : "n/a"}</b></div>
        <div><div className="small muted"><BedDouble size={12} style={{ verticalAlign: "-1px" }} /> {room} beds free</div><b>{h.beds.free} / {h.beds.total}</b></div>
      </div>
      <ul className="small" style={{ margin: ".3rem 0 0 1.1rem", padding: 0 }}>{h.reasons.slice(0, 2).map((r, i) => <li key={i}>{r}</li>)}</ul>
      {bad > 0 && <div className="small" style={{ color: "var(--bad)", marginTop: ".3rem" }}><AlertTriangle size={12} style={{ verticalAlign: "-1px" }} /> {bad} negative news item{bad > 1 ? "s" : ""} in the last 60 days</div>}
      <details style={{ marginTop: ".6rem" }}>
        <summary className="small" style={{ cursor: "pointer" }}>More details: recent activity, rating, news</summary>
        {st && <div className="small" style={{ background: "var(--bg)", borderRadius: 8, padding: ".5rem .6rem", margin: ".4rem 0" }}>
          <div>Last 30 days: <b>{st.cases_30d}</b> cases, <b style={{ color: st.adverse_30d ? "var(--warn)" : "var(--ok)" }}>{st.adverse_30d}</b> adverse outcomes</div>
          <div>Last 60 days: <b>{st.cases_60d}</b> cases, <b style={{ color: st.adverse_60d ? "var(--warn)" : "var(--ok)" }}>{st.adverse_60d}</b> adverse outcomes</div>
          <div className="muted">Rating ⭐ {h.rating} · Complications {st.complication_rate}% · Mortality {st.mortality_rate}% · Readmission {st.readmission_rate}% · Avg stay {st.avg_stay_days} days · {h.beds_total} beds</div>
        </div>}
        {h.reasons.length > 2 && <ul className="small" style={{ margin: ".3rem 0 0 1.1rem", padding: 0 }}>{h.reasons.slice(2).map((r, i) => <li key={i}>{r}</li>)}</ul>}
        {h.tradeoffs.length > 0 && <div className="small" style={{ color: "var(--warn)", marginTop: ".3rem" }}>Compared with #1: {h.tradeoffs.join(", ")}.</div>}
        <div style={{ marginTop: ".4rem" }}><News list={h.news} /></div>
      </details>
      <div className="row" style={{ marginTop: ".6rem" }}>
        <a className="btn sm" href={gmaps(h)} target="_blank" rel="noreferrer"><Navigation size={13} style={{ verticalAlign: "-2px" }} /> Directions</a>
        {h.phone && <a className="btn sm ghost" href={`tel:${h.phone}`}><Phone size={13} style={{ verticalAlign: "-2px" }} /> Call</a>}
      </div>
    </div>);
}

export default function Compare() {
  const [list, setList] = useState([]);
  const [cities, setCities] = useState([]);
  const [tid, setTid] = useState(null);
  const [where, setWhere] = useState("me"); // me | city | all
  const [city, setCity] = useState("");
  const [radius, setRadius] = useState(25);
  const [pos, setPos] = useState(null);
  const [types, setTypes] = useState(["government", "private", "corporate"]);
  const [room, setRoom] = useState("semi");
  const [onlyBeds, setOnlyBeds] = useState(false);
  const [preset, setPreset] = useState("balanced");
  const [w, setW] = useState(PRESETS.balanced[1]);
  const [adv, setAdv] = useState(false);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("rank");

  useEffect(() => { api("/treatments").then(setList).catch(() => {}); api("/cities").then(setCities).catch(() => {}); }, []);
  const choose = (p) => { setPreset(p); setW(PRESETS[p][1]); };
  const tname = useMemo(() => list.find((t) => t.id === tid)?.name, [list, tid]);

  const go = async () => {
    setErr(""); setBusy(true);
    try {
      let p = pos;
      if (where === "me" && !p) { p = await locate(); setPos(p); }
      const body = { treatmentId: tid, room, weights: w, types, onlyBeds };
      if (where === "me") Object.assign(body, p, { radiusKm: radius });
      if (where === "city") { body.city = city; const c = cities.find((x) => x.city === city); if (c) Object.assign(body, { lat: +c.lat, lng: +c.lng }); }
      setRes(await api("/compare", { method: "POST", body }));
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const toggleType = (t) => setTypes((a) => (a.includes(t) ? a.filter((x) => x !== t) : [...a, t]));
  const ready = tid && types.length && (where !== "city" || city);

  const R = res?.results || [], top3 = R.slice(0, 3);
  const rows = (f) => R.map((h, i) => ({ name: `#${h.rank} ${short(h.name)}`, v: f(h), c: COLORS[i % COLORS.length], top: i === 0 }));

  return (<>
    <h1>Compare hospitals</h1>
    <p className="muted">Pick a treatment, set your filters, and see the best hospitals ranked with the reasons, outcome analytics and recent news. Cancer, heart, knee, delivery and more.</p>

    <div className="card">
      <label>What treatment do you need?</label>
      <div className="row" style={{ alignItems: "center" }}>
        <select style={{ flex: 3 }} value={tid || ""} onChange={(e) => setTid(+e.target.value || null)}>
          <option value="">Choose a treatment, surgery or test…</option>
          {Object.entries(list.reduce((a, t) => ((a[t.specialty] ||= []).push(t), a), {})).map(([sp, ts]) => <optgroup key={sp} label={sp}>{ts.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
        </select>
      </div>
      <div style={{ marginTop: ".4rem" }}>{QUICK.map(([l, re]) => <button key={l} className="btn sm ghost" style={{ margin: ".15rem .25rem .15rem 0" }} onClick={() => setTid(list.find((t) => re.test(t.name))?.id || null)}>{l}</button>)}</div>

      <div className="grid g3 mt">
        <div>
          <label>Location</label>
          <select value={where} onChange={(e) => setWhere(e.target.value)}>
            <option value="me">Near my location</option><option value="city">A city I choose</option><option value="all">Anywhere in India</option>
          </select>
          {where === "me" && <div className="small" style={{ marginTop: ".3rem" }}><Crosshair size={12} style={{ verticalAlign: "-1px" }} /> Within <select style={{ width: "auto", display: "inline" }} value={radius} onChange={(e) => setRadius(+e.target.value)}>{[5, 10, 25, 50, 100, 300].map((r) => <option key={r} value={r}>{r} km</option>)}</select> {pos && <span className="pill ok">located</span>}</div>}
          {where === "city" && <select style={{ marginTop: ".3rem" }} value={city} onChange={(e) => setCity(e.target.value)}><option value="">Select city…</option>{cities.map((c) => <option key={c.city}>{c.city}</option>)}</select>}
        </div>
        <div>
          <label>Hospital type</label>
          {[["government", "Government"], ["private", "Private"], ["corporate", "Corporate chain"]].map(([k, l]) => (
            <label key={k} style={{ display: "flex", gap: ".4rem", alignItems: "center", fontWeight: 400 }}><input type="checkbox" style={{ width: "auto" }} checked={types.includes(k)} onChange={() => toggleType(k)} /> {l}</label>))}
        </div>
        <div>
          <label>Bed type</label>
          <select value={room} onChange={(e) => setRoom(e.target.value)}>{ROOMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <label style={{ display: "flex", gap: ".4rem", alignItems: "center", fontWeight: 400, marginTop: ".4rem" }}><input type="checkbox" style={{ width: "auto" }} checked={onlyBeds} onChange={(e) => setOnlyBeds(e.target.checked)} /> Only hospitals with free beds</label>
        </div>
      </div>

      <label className="mt" style={{ display: "block" }}>What matters most to you?</label>
      <div>{Object.entries(PRESETS).map(([k, [l]]) => <button key={k} className={`btn sm ${preset === k ? "" : "ghost"}`} style={{ margin: ".15rem .3rem .15rem 0" }} onClick={() => choose(k)}>{l}</button>)}
        <button className="btn sm ghost" onClick={() => setAdv(!adv)}><SlidersHorizontal size={13} style={{ verticalAlign: "-2px" }} /> Fine-tune</button></div>
      {adv && <div className="grid g3 mt">{Object.keys(WLABEL).map((k) => <div key={k}><label>{WLABEL[k]}: {w[k]}</label><input type="range" min="0" max="100" value={w[k]} onChange={(e) => { setPreset(""); setW({ ...w, [k]: +e.target.value }); }} /></div>)}</div>}

      <div className="row mt"><button className="btn" onClick={go} disabled={!ready || busy}>{busy ? "Comparing…" : "Compare hospitals"}</button></div>
      {err && <p className="err">{err}</p>}
    </div>

    {res && !R.length && <p className="mt muted">No hospitals match these filters. Try a larger radius, more hospital types, or another city.</p>}

    {R.length > 0 && <>
      <p className="small muted mt"><b>{res.summary.total_matching}</b> hospitals for <b>{tname || res.treatment}</b> · average cost <b>{inr(res.summary.avg_cost)}</b> · average success rate <b>{res.summary.avg_success}%</b>. Costs are indicative. <b>Outcome stats and news are demo data</b> until real sources are connected.</p>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(290px,1fr))" }}>{top3.map((h) => <HospitalCard key={h.id} h={h} room={room} lat={pos?.lat} />)}</div>

      <div className="row mt" style={{ gap: ".3rem", borderBottom: "1px solid var(--line)", paddingBottom: ".5rem" }}>
        {[["rank", "Ranking", Trophy], ["out", "Outcomes", TrendingUp], ["cost", "Cost and beds", BedDouble], ["news", "News", Newspaper]].map(([k, l, Icon]) => (
          <button key={k} className={`btn sm ${tab === k ? "" : "ghost"}`} style={{ flex: "0 0 auto" }} onClick={() => setTab(k)}><Icon size={13} style={{ verticalAlign: "-2px" }} /> {l}</button>))}
      </div>

      {tab === "rank" && <div className="mt" style={{ display: "grid", gap: "1rem" }}>
        <ScoreBreakdown items={R} w={res.weights} />
        {R.length > 3 && <div className="card" style={{ overflowX: "auto" }}>
          <b>Other options</b>
          <table><thead><tr><th>#</th><th>Hospital</th><th>Type</th><th className="r">Est. cost</th><th className="r">Success</th><th className="r">Cases/yr</th><th className="r">Distance</th><th className="r">Score</th><th></th></tr></thead>
            <tbody>{R.slice(3).map((h) => <tr key={h.id}><td>{h.rank}</td><td>{short(h.name)}</td><td>{typePill(h.type)}</td><td className="r">{inr(h.estimate.low)} – {inr(h.estimate.high)}</td><td className="r">{h.stats?.success_rate ?? "—"}%</td><td className="r">{h.stats?.annual_cases ?? "—"}</td><td className="r">{h.distance_km != null ? `${h.distance_km} km` : "—"}</td><td className="r"><b>{h.score}</b></td><td><a href={gmaps(h)} target="_blank" rel="noreferrer">Map</a></td></tr>)}</tbody></table>
        </div>}
      </div>}

      {tab === "out" && <div className="mt grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
        <Bars title="Success rate (%)" hint="Share of cases with a good outcome. Higher is better." rows={rows((h) => h.stats?.success_rate ?? 0)} fmt={(v) => `${v}%`} />
        <Bars title="Complication + mortality rate (%)" hint="Lower is better." rows={rows((h) => +(((h.stats?.complication_rate || 0) + (h.stats?.mortality_rate || 0))).toFixed(1))} fmt={(v) => `${v}%`} color="#c0392b" />
        <Bars title="Cases handled per year" hint="Experience with this kind of treatment." rows={rows((h) => h.stats?.annual_cases ?? 0)} />
        <Trend items={top3} />
        <div className="card" style={{ overflowX: "auto", gridColumn: "1 / -1" }}>
          <b>Last 30 and 60 days</b><div className="small muted">Recent cases, and how many had an adverse outcome (failure, complication or death).</div>
          <table><thead><tr><th>#</th><th>Hospital</th><th className="r">Cases 30d</th><th className="r">Adverse 30d</th><th className="r">Cases 60d</th><th className="r">Adverse 60d</th><th className="r">Trend</th></tr></thead>
            <tbody>{R.map((h) => { const s = h.stats, m = s?.monthly || [], up = m.length > 1 && m[5] >= m[0]; return (
              <tr key={h.id}><td>{h.rank}</td><td>{short(h.name)}</td><td className="r">{s?.cases_30d ?? "—"}</td><td className="r">{s?.adverse_30d ?? "—"}</td><td className="r">{s?.cases_60d ?? "—"}</td><td className="r">{s?.adverse_60d ?? "—"}</td><td className="r" style={{ color: up ? "var(--ok)" : "var(--warn)" }}>{up ? "▲ rising" : "▼ falling"}</td></tr>); })}</tbody></table>
        </div>
      </div>}

      {tab === "cost" && <div className="mt grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
        <Bars title="Estimated cost (middle of range)" hint="Lower is cheaper." rows={rows((h) => h.estimate.mid)} fmt={inr} />
        <Bars title={`Free ${room} beds right now`} hint="Indicative. Call to confirm." rows={rows((h) => h.beds.free)} />
        <Bars title="Hospital size (total beds)" rows={rows((h) => h.beds_total || 0)} />
      </div>}

      {tab === "news" && <div className="mt">
        <p className="small muted">Latest headlines per shortlisted hospital. These are <b>sample headlines (demo)</b>; a live news source is not connected yet.</p>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))" }}>{R.filter((h) => h.news.length).slice(0, 8).map((h) => <div key={h.id} className="card"><b>#{h.rank} {short(h.name)}</b><News list={h.news} /></div>)}</div>
      </div>}
      <p className="small muted mt">This ranking helps you shortlist. It is not medical advice: confirm costs and availability with the hospital.</p>
    </>}
  </>);
}
