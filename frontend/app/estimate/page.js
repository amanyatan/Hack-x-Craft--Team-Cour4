"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, inr } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import TreatmentSelect from "@/components/TreatmentSelect";
import Select from "@/components/Select";

function Estimator() {
  const sp = useSearchParams();
  const { user } = useAuth();
  const [f, setF] = useState({ treatmentId: +sp.get("t") || null, tier: 2, type: "private", room: "semi" });
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");
  const [bill, setBill] = useState("");
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const run = async (x = f) => {
    if (!x.treatmentId) return;
    setErr(""); setR(null);
    try { setR(await api("/estimate", { method: "POST", body: x })); } catch (e) { setErr(e.message); }
  };
  useEffect(() => { if (f.treatmentId) run(); }, []); // eslint-disable-line

  const submitBill = async () => {
    try { await api("/bills", { method: "POST", body: { treatmentId: f.treatmentId, tier: +f.tier, type: f.type, amount: +bill } }); setMsg("Thanks — your bill helps calibrate future estimates."); setBill(""); }
    catch (e) { setMsg(e.message); }
  };

  return (<>
    <h1>Medical cost estimator</h1>
    <div className="card"><div className="row">
      <div style={{ flex: 2 }}><label>Treatment / test</label><TreatmentSelect value={f.treatmentId} onChange={(v) => setF({ ...f, treatmentId: v })} /></div>
      <div><label>City tier</label><Select value={f.tier} onChange={set("tier")}><option value={1}>Tier 1 (metro)</option><option value={2}>Tier 2</option><option value={3}>Tier 3</option></Select></div>
      <div><label>Hospital type</label><Select value={f.type} onChange={set("type")}><option value="government">Government</option><option value="private">Private</option><option value="corporate">Corporate</option></Select></div>
      <div><label>Room</label><Select value={f.room} onChange={set("room")}><option value="general">General ward</option><option value="semi">Semi-private</option><option value="private">Private</option><option value="icu">ICU</option></Select></div>
      <button className="btn" onClick={() => run()} disabled={!f.treatmentId}>Estimate</button>
    </div>{err && <p className="err">{err}</p>}</div>

    {r && <div className="grid g2 mt">
      <div className="card">
        <p className="muted small">{r.treatment.name} · {r.treatment.specialty}</p>
        <div className="big">{inr(r.range.low)} – {inr(r.range.high)}</div>
        <p className="muted">Most likely around {inr(r.range.mid)} · confidence <span className={`pill ${r.confidence.level === "high" ? "low" : r.confidence.level === "medium" ? "medium" : "high"}`}>{r.confidence.level}</span></p>
        <p className="small muted">{r.confidence.reason}</p>
        <h3 className="mt">Itemised</h3>
        <table><tbody>{r.breakdown.map((b) => <tr key={b.item}><td>{b.item}</td><td className="r">{inr(b.amount)}</td></tr>)}</tbody></table>
      </div>
      <div className="card">
        {r.possible_extras.length > 0 && <><h3>Possible extra costs</h3>
          <table><tbody>{r.possible_extras.map((x) => <tr key={x.item}><td>{x.item}</td><td className="r">{inr(x.low)} – {inr(x.high)}</td></tr>)}</tbody></table></>}
        <h3 className="mt">Data sources</h3><ul className="small muted">{r.sources.map((s) => <li key={s}>{s}</li>)}</ul>
        <div className="alert warn small">{r.disclaimer}</div>
        {user && <><h3>Paid for this recently?</h3><p className="small muted">Share the bill amount (no personal details) to improve estimates.</p>
          <div className="row"><input type="number" min="1" value={bill} onChange={(e) => setBill(e.target.value)} placeholder="₹ amount" /><button className="btn sm" onClick={submitBill} disabled={!bill}>Submit</button></div>{msg && <p className="small">{msg}</p>}</>}
      </div>
    </div>}
  </>);
}
export default function Page() { return <Suspense><Estimator /></Suspense>; }
