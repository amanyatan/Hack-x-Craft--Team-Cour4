"use client";
import { useCallback, useEffect, useState } from "react";
import { Phone, PhoneCall, ShieldAlert, HeartPulse, UserRound, CheckCircle2, Clock3, PhoneMissed } from "lucide-react";
import { api, locate } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import Facility from "@/components/Facility";
import Select from "@/components/Select";

const STATE = {
  calling: ["In progress", "medium", Clock3], answered: ["You answered", "ok", CheckCircle2], contact: ["Calling your contact", "medium", PhoneCall],
  contact_reached: ["Your contact was reached", "ok", CheckCircle2], contact_unreached: ["Contact did not answer", "high", PhoneMissed],
  no_contact: ["Missed, no contact set", "high", PhoneMissed], failed: ["Calls could not be placed", "high", PhoneMissed],
};
const fmtTime = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const second = (t) => { const [h, m] = t.split(":").map(Number); return `${String((h + 12) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };

function CheckIn() {
  const [d, setD] = useState(null);
  const [f, setF] = useState({ enabled: false, phone: "", language: "hi", interval_hours: 24, first_time: "09:00", contact_name: "", contact_relation: "", contact_phone: "", consent: false, contact_consent: false });
  const [msg, setMsg] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(""), [offline, setOffline] = useState(false);
  const load = useCallback(() => api("/checkin").then((r) => {
    setD(r); setOffline(false);
    if (r.settings) { const s = r.settings; setF({ enabled: s.enabled, phone: (s.phone || "").replace("+91", ""), language: s.language, interval_hours: s.interval_hours, first_time: s.first_time, contact_name: s.contact_name || "", contact_relation: s.contact_relation || "", contact_phone: (s.contact_phone || "").replace("+91", ""), consent: !!s.consent_at, contact_consent: !!s.contact_consent_at }); }
    else if (r.ready[0]) setF((x) => ({ ...x, language: r.ready.includes(x.language) ? x.language : r.ready[0] }));
  }).catch(() => setOffline(true)), []); // a failed background refresh is not an error of the user's action: show a quiet note and try again
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const save = async (e) => {
    e.preventDefault(); setErr(""); setMsg(""); setBusy("save");
    try { await api("/checkin", { method: "PUT", body: f }); setMsg(f.enabled ? "Saved. Check-in calls are on." : "Saved. Check-in calls are off."); load(); } catch (e2) { setErr(e2.message); } finally { setBusy(""); }
  };
  const test = async () => { setErr(""); setMsg(""); setBusy("test"); try { await api("/checkin/test", { method: "POST" }); setMsg("Calling you now. Pick up to hear the check-in."); load(); } catch (e2) { setErr(e2.message); } finally { setBusy(""); } };
  if (!d) return <div className="card"><p className="muted">Loading…</p></div>;
  const none = d.ready.length === 0;

  return (
    <form className="card ec-form" onSubmit={save}>
      <div className="ec-top">
        <span className="ec-ic"><ShieldAlert size={24} /></span>
        <div><h2 style={{ margin: 0 }}>Safety check-in calls</h2>
          <p className="muted" style={{ margin: ".25rem 0 0" }}>A voice agent phones you every 12 or 24 hours and asks if you are well and have taken your medicines. If you do not pick up, it tries {d.max_tries} times, {d.retry_gap_min} minutes apart. After that it phones the person you trust, so someone checks on you.</p></div>
      </div>
      {offline && <div className="alert warn small">Reconnecting to the server… your saved settings are safe. This can take up to a minute if the server was asleep.</div>}
      {none && <div className="alert warn small">The check-in voice agents are not published yet, so calls cannot be switched on.</div>}

      <div className="ec-flow">
        <div><span>1</span><b>We call you</b><small>&quot;Hello, am I speaking with {"<your name>"}? Are you well? Did you take your medicines?&quot;</small></div>
        <div><span>2</span><b>No answer? Try again</b><small>Up to {d.max_tries} calls, {d.retry_gap_min} minutes apart.</small></div>
        <div><span>3</span><b>Then we call your contact</b><small>&quot;Your parent did not pick up, please call and check on them.&quot;</small></div>
      </div>

      <label className="ec-switch"><input type="checkbox" checked={f.enabled} onChange={set("enabled")} disabled={none} /><i /> <b>{f.enabled ? "Check-in calls are ON" : "Check-in calls are OFF"}</b></label>

      <h3 className="ec-h"><Phone size={17} /> Calls to you</h3>
      <div className="row">
        <div><label>Your mobile number</label><input inputMode="numeric" maxLength={10} value={f.phone} onChange={set("phone")} placeholder="10-digit number" /></div>
        <div><label>Language</label><Select value={f.language} onChange={set("language")}>{d.ready.map((l) => <option key={l} value={l}>{d.languages[l].name} ({d.languages[l].native})</option>)}</Select></div>
      </div>
      <div className="row">
        <div><label>How often?</label><Select value={f.interval_hours} onChange={(e) => setF({ ...f, interval_hours: +e.target.value })}><option value={24}>Once a day (every 24 hours)</option><option value={12}>Twice a day (every 12 hours)</option></Select></div>
        <div><label>First call at</label><input type="time" value={f.first_time} onChange={set("first_time")} /></div>
      </div>
      <p className="small muted" style={{ margin: 0 }}>You will be called at <b>{fmtTime(f.first_time || "09:00")}</b>{f.interval_hours === 12 && <> and <b>{fmtTime(second(f.first_time || "09:00"))}</b></>} every day (India time).</p>

      <h3 className="ec-h"><UserRound size={17} /> Your emergency contact</h3>
      <div className="row">
        <div><label>Their name</label><input value={f.contact_name} onChange={set("contact_name")} placeholder="For example Rahul" /></div>
        <div><label>How are they related to you?</label><Select value={f.contact_relation} onChange={set("contact_relation")}><option value="">Choose…</option>{d.relations.map((r) => <option key={r}>{r}</option>)}</Select></div>
        <div><label>Their mobile number</label><input inputMode="numeric" maxLength={10} value={f.contact_phone} onChange={set("contact_phone")} placeholder="10-digit number" /></div>
      </div>
      <label className="ec-check"><input type="checkbox" checked={f.contact_consent} onChange={set("contact_consent")} /> My contact knows about this and agrees to get a call from NuroCare if I do not answer.</label>
      <label className="ec-check"><input type="checkbox" checked={f.consent} onChange={set("consent")} /> I agree to receive these check-in calls on my number.</label>

      <div className="row" style={{ alignItems: "center" }}>
        <button className="btn" disabled={busy === "save"} style={{ flex: "0 0 auto" }}>{busy === "save" ? "Saving…" : "Save"}</button>
        <button type="button" className="btn ghost" disabled={!d.settings?.consent_at || busy === "test"} onClick={test} style={{ flex: "0 0 auto" }}><PhoneCall size={15} style={{ verticalAlign: "-2px" }} /> Call me now to hear it</button>
        {msg && <span className="small" style={{ color: "var(--ok)" }}>{msg}</span>}{err && <span className="small err">{err}</span>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>Calls come from NuroCare&apos;s number. The agent never diagnoses or names medicines. It cannot replace emergency services: in an emergency call 108 or 112.</p>

      {d.runs.filter((r) => !r.time.startsWith("test-")).length > 0 && <>
        <h3 className="ec-h"><HeartPulse size={17} /> Recent check-ins</h3>
        <div className="ec-runs">{d.runs.filter((r) => !r.time.startsWith("test-")).map((r) => { const [t, cls, Icon] = STATE[r.state] || ["", "", Clock3]; return (
          <div key={r.id}><Icon size={17} /><div style={{ flex: 1 }}><b>{new Date(r.date + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {fmtTime(r.time)}</b>
            <div className="small muted">{r.attempts} {r.attempts === 1 ? "call" : "calls"} to you{r.contact_attempts ? `, ${r.contact_attempts} to your contact` : ""}</div></div><span className={`pill ${cls}`}>{t}</span></div>); })}</div></>}
    </form>);
}

export default function Emergency() {
  const user = useRequireAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const load = (pos) => api(`/emergency${pos ? `?lat=${pos.lat}&lng=${pos.lng}` : ""}`).then(setD).catch((e) => setErr(e.message));
  useEffect(() => { if (user) locate().then(load).catch(() => load(null)); }, [user]); // eslint-disable-line
  if (!user) return null;
  return (<>
    <div className="alert bad"><h2 style={{ marginTop: 0 }}>🚨 In an emergency, call now</h2>
      <p style={{ fontSize: "1.3rem", margin: 0 }}><a href="tel:108"><b>108</b> Ambulance</a> · <a href="tel:112"><b>112</b> Emergency</a> · <a href="tel:1091">1091 Women</a> · <a href="tel:1098">1098 Child</a></p></div>
    <div className="mt"><CheckIn /></div>
    <h2 className="mt">Nearest 24x7 emergency facilities</h2>
    <p className="muted small">{d?.hospitals?.[0]?.distance_km == null ? "Allow location access to sort by distance." : "Sorted by distance from you."} Bed counts are demo values, so always call ahead.</p>
    {err && <p className="err">{err}</p>}
    <div className="grid g2">{d?.hospitals.map((h) => <Facility key={h.id} h={h} />)}</div>
  </>);
}
