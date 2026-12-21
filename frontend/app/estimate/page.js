"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building, Building2, Hospital, Landmark, BedDouble, Crown, HeartPulse, Home, Store, ArrowRight } from "lucide-react";
import { api, inr } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import TreatmentSelect from "@/components/TreatmentSelect";
import Select from "@/components/Select";
import LiveLocation from "@/components/LiveLocation";

const TIERS = [[1, Building2, "Big metro city", "Delhi, Mumbai, Bengaluru, Chennai…"], [2, Building, "Large city", "Bhopal, Indore, Jaipur, Lucknow…"], [3, Home, "Smaller town", "District towns and nearby areas"]];
const TYPES = [["government", Landmark, "Government", "Lowest cost, but waiting can be longer"], ["private", Hospital, "Private", "Good comfort and shorter waits"], ["corporate", Crown, "Corporate chain", "Premium facilities, highest cost"]];
const ROOMS = [["general", BedDouble, "General ward", "Shared ward, lowest cost"], ["semi", Store, "Semi-private", "Shared by two or three"], ["private", Hospital, "Private room", "A room just for you"], ["icu", HeartPulse, "ICU", "Intensive care, for serious cases"]];
const km = (a, b) => { const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r, x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const SURE = { high: ["We are quite sure", "ok"], medium: ["Fairly sure", "medium"], low: ["Not very sure", "high"] };

function Tiles({ items, value, onPick, cols = 3 }) {
  return <div className={`cp-tiles ${cols === 4 ? "four" : ""}`}>{items.map(([k, Icon, t, d]) => <button key={k} type="button" className={`cp-tile ${String(value) === String(k) ? "on" : ""}`} onClick={() => onPick(k)}><Icon size={22} /><b>{t}</b><small>{d}</small></button>)}</div>;
}

function Estimator() {
  const sp = useSearchParams();
  const { user } = useAuth();
  const [f, setF] = useState({ treatmentId: +sp.get("t") || null, tier: 2, type: "private", room: "semi" });
  const [cities, setCities] = useState([]);
  const [near, setNear] = useState("");
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [bill, setBill] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { api("/cities").then(setCities).catch(() => {}); }, []);

  const run = async (x = f) => {
    if (!x.treatmentId) return;
    setErr(""); setR(null); setBusy(true);
    try { setR(await api("/estimate", { method: "POST", body: { ...x, tier: +x.tier } })); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { if (f.treatmentId) run(); }, []); // eslint-disable-line
  // pick the city tier from where the person is: the nearest known city, if it is within 60 km
  const fromLocation = (p) => {
    const c = cities.map((c) => ({ ...c, d: km(p, { lat: +c.lat, lng: +c.lng }) })).sort((a, b) => a.d - b.d)[0];
    if (c && c.d <= 60) { setNear(`${c.city} (${c.state}), tier ${c.tier}`); setF((x) => ({ ...x, tier: c.tier })); } else setNear("No listed city within 60 km, so choose the closest kind of place below.");
  };
  const submitBill = async () => {
    try { await api("/bills", { method: "POST", body: { treatmentId: f.treatmentId, tier: +f.tier, type: f.type, amount: +bill } }); setMsg("Thank you. Your bill helps make future estimates better."); setBill(""); }
    catch (e) { setMsg(e.message); }
  };
  const span = r ? Math.max(1, r.range.high - r.range.low) : 1, midAt = r ? ((r.range.mid - r.range.low) / span) * 100 : 50;
  const total = r ? r.breakdown.reduce((s, b) => s + b.amount, 0) || 1 : 1;

  return (<>
    <h1>Cost estimator</h1>
    <p className="muted">Find out roughly what a treatment may cost before you go. Answer four quick questions and you will get a range you can plan around, not a fixed price.</p>

    <section className="card cp-step">
      <h2><span>1</span> What treatment or test do you need?</h2>
      <TreatmentSelect value={f.treatmentId} onChange={(v) => setF({ ...f, treatmentId: v })} />
    </section>

    <section className="card cp-step">
      <h2><span>2</span> What kind of place will you go to?</h2>
      <Tiles items={TIERS} value={f.tier} onPick={(k) => setF({ ...f, tier: k })} />
      <div className="cp-where">
        <LiveLocation label="Use my location to choose" onFix={fromLocation} />
        {near && <p className="small" style={{ margin: ".6rem 0 0" }}><b>{near}</b></p>}
        <div style={{ marginTop: ".6rem" }}><label className="small muted">Or pick your city</label>
          <Select value="" onChange={(e) => { const c = cities.find((x) => x.city === e.target.value); if (c) { setF({ ...f, tier: c.tier }); setNear(`${c.city} (${c.state}), tier ${c.tier}`); } }}><option value="">Choose a city…</option>{cities.map((c) => <option key={c.city}>{c.city}</option>)}</Select></div>
      </div>
    </section>

    <section className="card cp-step">
      <h2><span>3</span> What kind of hospital?</h2>
      <Tiles items={TYPES} value={f.type} onPick={(k) => setF({ ...f, type: k })} />
    </section>

    <section className="card cp-step">
      <h2><span>4</span> Which room, if you need to stay?</h2>
      <Tiles items={ROOMS} value={f.room} onPick={(k) => setF({ ...f, room: k })} cols={4} />
      <p className="small muted" style={{ margin: 0 }}>For a consultation or a test you do not need a room, so any choice is fine.</p>
    </section>

    <div className="cp-go"><button className="btn" onClick={() => run()} disabled={!f.treatmentId || busy}>{busy ? "Working it out…" : "Show my estimate"}</button>{!f.treatmentId && <span className="small muted">Choose a treatment first.</span>}</div>
    {err && <p className="err">{err}</p>}

    {r && <div className="es-res">
      <div className="card es-hero">
        <p className="muted small" style={{ margin: 0 }}>{r.treatment.name} · {r.treatment.specialty}</p>
        <p className="es-lead">You may pay</p>
        <div className="big">{inr(r.range.low)} – {inr(r.range.high)}</div>
        <div className="es-bar" aria-hidden><i style={{ left: `${midAt}%` }} /></div>
        <div className="es-bar-l"><span>{inr(r.range.low)}<small>lowest</small></span><span style={{ textAlign: "center" }}>{inr(r.range.mid)}<small>most likely</small></span><span style={{ textAlign: "right" }}>{inr(r.range.high)}<small>highest</small></span></div>
        <p style={{ margin: ".6rem 0 0" }}>How sure are we? <span className={`pill ${SURE[r.confidence.level]?.[1] || ""}`}>{SURE[r.confidence.level]?.[0] || r.confidence.level}</span> <span className="small muted">{r.confidence.reason}</span></p>
      </div>

      <div className="grid g2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Where the money goes</h3>
          <div className="es-items">{r.breakdown.map((b) => <div key={b.item}><div><span>{b.item}</span><b>{inr(b.amount)}</b></div><i><u style={{ width: `${Math.max(4, (b.amount / total) * 100)}%` }} /></i></div>)}</div>
        </div>
        <div className="card">
          {r.possible_extras.length > 0 ? <><h3 style={{ marginTop: 0 }}>Things that could cost extra</h3><p className="small muted" style={{ marginTop: 0 }}>Not in the range above. They only apply if your doctor needs them.</p>
            <div className="es-items">{r.possible_extras.map((x) => <div key={x.item}><div><span>{x.item}</span><b>{inr(x.low)} – {inr(x.high)}</b></div></div>)}</div></> : <><h3 style={{ marginTop: 0 }}>Extra costs</h3><p className="muted">No common extra costs are listed for this treatment.</p></>}
        </div>
      </div>

      <div className="card cp-next">
        <div><b>Want to see which hospitals offer this, and at what price?</b><div className="small muted">Compare hospitals for {r.treatment.name} by cost, results and distance.</div></div>
        <Link className="btn" href={`/compare?t=${f.treatmentId}`}>Compare hospitals <ArrowRight size={15} style={{ verticalAlign: "-3px" }} /></Link>
      </div>

      <div className="alert warn small">{r.disclaimer}</div>
      <details className="card"><summary style={{ cursor: "pointer" }}>Where do these numbers come from?</summary><ul className="small muted">{r.sources.map((s) => <li key={s}>{s}</li>)}</ul></details>
      {user && <div className="card"><h3 style={{ marginTop: 0 }}>Paid for this recently?</h3><p className="small muted">Share only the bill amount, no personal details, to make estimates better for others.</p>
        <div className="row"><input type="number" min="1" value={bill} onChange={(e) => setBill(e.target.value)} placeholder="Amount in ₹" /><button className="btn sm" onClick={submitBill} disabled={!bill}>Share</button></div>{msg && <p className="small">{msg}</p>}</div>}
    </div>}
  </>);
}
export default function Page() { return <Suspense><Estimator /></Suspense>; }
