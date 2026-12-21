"use client";
import { useEffect, useState } from "react";
import { MapPin, Trash2, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import Select from "@/components/Select";
import ChipInput from "@/components/ChipInput";
import LiveLocation from "@/components/LiveLocation";

const CONDITIONS = ["Diabetes", "High blood pressure", "Asthma", "Thyroid", "Heart disease", "Arthritis", "Kidney disease", "Anaemia"];
const ALLERGIES = ["Penicillin", "Sulfa drugs", "Aspirin", "Dust", "Pollen", "Peanuts", "Seafood", "Latex"];
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

export default function Profile() {
  const user = useRequireAuth();
  const [p, setP] = useState({ age: "", gender: "", city: "", conditions: "", allergies: "", consent: false, latitude: "", longitude: "", location_label: "", location_at: "" });
  const [live, setLive] = useState(null); // what the live location feed currently says
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) api("/profile").then((r) => setP((x) => ({ ...x, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ""])) }))).catch(() => {}); }, [user]);
  if (!user) return null;
  const set = (k) => (e) => { const v = e.target.value; setP((x) => ({ ...x, [k]: v })); };

  const useLive = () => live && setP((x) => ({ ...x, latitude: live.lat, longitude: live.lng, location_label: live.place?.label || `${live.lat.toFixed(4)}, ${live.lng.toFixed(4)}`, location_at: new Date().toISOString(), city: x.city || live.place?.city || "" }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setMsg("");
    try { const r = await api("/profile", { method: "PUT", body: p }); setMsg(r.note || "Saved."); if (r.consent === false) setP((x) => ({ ...x, latitude: "", longitude: "", location_label: "", location_at: "" })); } catch (e2) { setMsg(e2.message); } finally { setBusy(false); }
  };
  const saved = p.latitude !== "" && p.longitude !== "";

  return (<>
    <div className="pf-head"><span className="avatar" style={{ width: 56, height: 56, fontSize: 18 }}>{initials(user.name)}</span>
      <div><h1 style={{ margin: 0 }}>Health profile</h1><p className="muted" style={{ margin: ".2rem 0 0" }}>{user.name} · {user.email}</p></div></div>

    <form className="grid mt" style={{ gap: "14px" }} onSubmit={save}>
      <div className="card pf-consent">
        <ShieldCheck size={22} />
        <label><input type="checkbox" style={{ width: "auto", marginRight: ".5rem" }} checked={p.consent} onChange={(e) => setP({ ...p, consent: e.target.checked })} />
          I agree to store the optional health details below so NuroCare can personalise things for me. I can untick this and save at any time to erase them.</label>
      </div>

      <fieldset disabled={!p.consent} className="pf-set">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>About you</h3>
          <div className="row"><div><label>Age</label><input type="number" min="0" max="120" value={p.age} onChange={set("age")} /></div>
            <div><label>Gender</label><Select value={p.gender} onChange={set("gender")}><option value="">Choose…</option><option>Female</option><option>Male</option><option>Other</option></Select></div>
            <div><label>City</label><input value={p.city} onChange={set("city")} placeholder="For example Bhopal" /></div></div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}><MapPin size={18} style={{ verticalAlign: "-3px" }} /> Your location</h3>
          <p className="muted small" style={{ marginTop: 0 }}>Add your location to find doctors and hospitals near you. It is read from your device when you tap the button and only saved if you press &quot;Save this location&quot; and then Save.</p>
          <LiveLocation map label="Add your location" onFix={setLive} />
          {live && <div className="row mt"><button type="button" className="btn sm" onClick={useLive}>Save this location to my profile</button></div>}
          {saved && <div className="pf-loc"><div><b>Saved location</b><div className="small muted">{p.location_label || `${p.latitude}, ${p.longitude}`}</div>
            {p.location_at && <div className="small muted">Updated {new Date(p.location_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</div>}</div>
            <button type="button" className="btn sm ghost danger-t" onClick={() => setP({ ...p, latitude: "", longitude: "", location_label: "", location_at: "" })}><Trash2 size={13} style={{ verticalAlign: "-2px" }} /> Remove</button></div>}
        </div>

        <div className="card"><h3 style={{ marginTop: 0 }}>Existing conditions</h3><p className="muted small" style={{ marginTop: 0 }}>Tap what applies to you, or add your own. This helps your guide and your doctor, it is not a diagnosis.</p>
          <ChipInput value={p.conditions} onChange={(v) => setP((x) => ({ ...x, conditions: v }))} suggestions={CONDITIONS} placeholder="Another condition" /></div>

        <div className="card"><h3 style={{ marginTop: 0 }}>Allergies</h3><p className="muted small" style={{ marginTop: 0 }}>Medicines, food or anything else you react to.</p>
          <ChipInput value={p.allergies} onChange={(v) => setP((x) => ({ ...x, allergies: v }))} suggestions={ALLERGIES} placeholder="Another allergy" /></div>
      </fieldset>

      <div className="row" style={{ alignItems: "center" }}><button className="btn" disabled={busy} style={{ flex: "0 0 auto", padding: "12px 28px" }}>{busy ? "Saving…" : "Save profile"}</button>{msg && <span className="small">{msg}</span>}</div>
    </form>
  </>);
}
