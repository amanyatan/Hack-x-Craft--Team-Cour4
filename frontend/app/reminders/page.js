"use client";
import { useCallback, useEffect, useState } from "react";
import { Pill, Phone, Plus, X, PhoneCall } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import Select from "@/components/Select";

const PRESET = ["08:00", "13:00", "18:00", "21:00"];
const label = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

export default function Reminders() {
  const user = useRequireAuth();
  const [meta, setMeta] = useState(null); // languages, ready, history
  const [f, setF] = useState({ phone: "", language: "hi", times: [], consent: false });
  const [on, setOn] = useState(false);
  const [add, setAdd] = useState("09:00");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api("/reminders"); setMeta(d);
      if (d.reminder) { setF({ phone: d.reminder.phone.replace(/^\+91/, ""), language: d.reminder.language, times: d.reminder.times, consent: !!d.reminder.consent_at }); setOn(d.reminder.enabled); }
    } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { if (user) load(); }, [user, load]);

  const save = async (enabled) => {
    setErr(""); setMsg(""); setBusy(true);
    try { await api("/reminders", { method: "PUT", body: { ...f, enabled } }); setOn(enabled); setMsg(enabled ? "Reminders are ON" : "Reminders are OFF"); await load(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const addTime = (t) => setF((x) => (x.times.includes(t) || x.times.length >= 4 ? x : { ...x, times: [...x.times, t].sort() }));
  // one press: save the details, switch the schedule on, and ring the number now
  const place = async () => {
    setErr(""); setMsg(""); setBusy(true);
    try {
      await api("/reminders", { method: "PUT", body: { ...f, times: f.times.length ? f.times : PRESET, enabled: true } });
      if (!f.times.length) setF((x) => ({ ...x, times: PRESET }));
      setOn(true); await api("/reminders/test", { method: "POST" });
      setMsg(`Calling +91 ${f.phone} now. Please pick up. Your reminders are ON.`); await load();
    } catch (e) { setErr(e.message); await load().catch(() => {}); } finally { setBusy(false); }
  };
  const test = async () => { setErr(""); setMsg(""); setBusy(true); try { await api("/reminders/test", { method: "POST" }); setMsg("Calling you now. Please pick up."); await load(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };

  if (!user) return null;
  const L = meta?.languages, lang = L?.[f.language], ready = meta?.ready.includes(f.language);
  return (<>
    <h1><Pill size={26} style={{ verticalAlign: "-4px" }} /> Set up your follow-up automation</h1>
    <p className="muted">Tell us your number, language and times. Press <b>Place call</b>: Asha calls you right now, and from then on she phones you at your times to remind you to take your medicine. You can change the details any time.</p>

    <div className="card" style={{ maxWidth: 680 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
        <div><b style={{ fontSize: "1.15rem" }}>Reminder calls</b><div className="small muted">{on ? "ON: you will get a call at the times below" : "OFF"}</div></div>
        <button role="switch" aria-checked={on} aria-label="Reminder calls" disabled={busy} onClick={() => save(!on)}
          style={{ width: 62, height: 34, borderRadius: 99, border: 0, cursor: "pointer", position: "relative", background: on ? "var(--ok)" : "#b6c2cc", transition: ".2s", flex: "0 0 auto" }}>
          <span style={{ position: "absolute", top: 4, left: on ? 32 : 4, width: 26, height: 26, borderRadius: "50%", background: "#fff", transition: ".2s" }} />
        </button>
      </div>

      <div className="grid g2 mt" style={{ gap: ".8rem" }}>
        <div><label>Number to call (required, India +91)</label>
          <div style={{ display: "flex", gap: ".3rem" }}><span style={{ padding: ".55rem .6rem", border: "1px solid var(--line)", borderRadius: 8 }}>+91</span><input inputMode="numeric" maxLength={10} placeholder="10 digit number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, "") })} /></div></div>
        <div><label>Language of the call</label>
          <Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>{L && Object.entries(L).map(([k, v]) => <option key={k} value={k}>{v.native} ({v.name})</option>)}</Select></div>
      </div>

      <label className="mt" style={{ display: "block" }}>Call me at (up to 4 times a day)</label>
      <div>{f.times.map((t) => <span key={t} className="pill" style={{ fontSize: ".9rem", padding: ".25rem .5rem" }}>{label(t)} <button aria-label={`Remove ${label(t)}`} onClick={() => setF({ ...f, times: f.times.filter((x) => x !== t) })} style={{ border: 0, background: "none", cursor: "pointer", color: "inherit" }}><X size={12} /></button></span>)}
        {!f.times.length && <span className="muted small">No time added yet</span>}</div>
      <div className="row" style={{ marginTop: ".4rem", alignItems: "center" }}>
        <input type="time" style={{ maxWidth: 140, flex: "0 0 auto" }} value={add} onChange={(e) => setAdd(e.target.value)} />
        <button className="btn sm ghost" style={{ flex: "0 0 auto" }} disabled={f.times.length >= 4} onClick={() => addTime(add)}><Plus size={13} style={{ verticalAlign: "-2px" }} /> Add time</button>
        <button className="btn sm ghost" style={{ flex: "0 0 auto" }} onClick={() => setF({ ...f, times: PRESET })}>4 times a day</button>
      </div>

      {lang && <div className="mt" style={{ background: "var(--bg)", borderRadius: 10, padding: ".7rem .9rem" }}>
        <div className="small muted">What Asha will say in {lang.name}</div><div style={{ fontSize: "1.05rem" }}>{lang.text}</div></div>}

      <label className="mt" style={{ display: "flex", gap: ".5rem", alignItems: "flex-start", fontWeight: 400 }}>
        <input type="checkbox" style={{ width: "auto", marginTop: 4 }} checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
        <span className="small">I agree to receive automated reminder calls on this number at the times above. I can turn them off any time.</span></label>

      {meta && !ready && <p className="small" style={{ color: "var(--warn)" }}>The {lang?.name} voice agent is not published yet, so calls in this language cannot be switched on.</p>}
      {err && <p className="err">{err}</p>}{msg && <p className="small" style={{ color: "var(--ok)" }}>{msg}</p>}
      <div className="row mt"><button className="btn" onClick={place} disabled={busy || !ready || f.phone.length !== 10 || !f.consent}><PhoneCall size={14} style={{ verticalAlign: "-2px" }} /> {busy ? "Please wait…" : "Place call"}</button>
        <button className="btn ghost" onClick={() => save(on)} disabled={busy || f.phone.length !== 10}>Save changes</button></div>
      {(f.phone.length !== 10 || !f.consent) && <p className="small muted" style={{ marginBottom: 0 }}>Enter a 10 digit number and tick the box above to place the call.</p>}
    </div>

    {meta?.history.length > 0 && <div className="card mt" style={{ maxWidth: 680 }}>
      <b>Recent calls</b>
      {meta.history.map((h, i) => <div key={i} className="small" style={{ display: "flex", justifyContent: "space-between", padding: ".3rem 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
        <span><Phone size={12} style={{ verticalAlign: "-1px" }} /> {new Date(h.date + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {h.time.startsWith("test") ? "test call" : label(h.time)}</span>
        <span className={`pill ${h.status === "placed" ? "ok" : h.status === "failed" ? "high" : ""}`}>{h.status === "placed" ? "call placed" : h.status}</span></div>)}
    </div>}
    <p className="small muted mt">Reminders are only a nudge. Take medicines exactly as your doctor prescribed. In an emergency call 108 or 112.</p>
  </>);
}
