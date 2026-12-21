"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth, useRequireAuth } from "@/components/AuthProvider";
import Select from "@/components/Select";

export default function Profile() {
  const user = useRequireAuth();
  const { logout } = useAuth();
  const router = useRouter();
  const [p, setP] = useState({ age: "", gender: "", city: "", conditions: "", allergies: "", consent: false });
  const [msg, setMsg] = useState("");
  useEffect(() => { if (user) api("/profile").then((r) => setP((x) => ({ ...x, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ""])) }))); }, [user]);
  if (!user) return null;
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    try { const r = await api("/profile", { method: "PUT", body: p }); setMsg(r.note || "Saved."); } catch (e2) { setMsg(e2.message); }
  };
  const exportData = async () => {
    const d = await api("/me/export");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); a.download = "my-mednavigator-data.json"; a.click();
  };
  const del = async () => {
    if (!confirm("Permanently delete your account and all data? This cannot be undone.")) return;
    await api("/me", { method: "DELETE" }); logout(); router.push("/");
  };
  return (<>
    <h1>Health profile & privacy</h1>
    <p className="muted">{user.name} · {user.email} · {user.role}</p>
    <form className="card grid mt" onSubmit={save}>
      <label style={{ display: "flex", gap: ".5rem", alignItems: "flex-start", color: "var(--ink)" }}><input type="checkbox" style={{ width: "auto", marginTop: 4 }} checked={p.consent} onChange={(e) => setP({ ...p, consent: e.target.checked })} />
        <span>I consent to storing the optional health details below to personalise my experience. I can withdraw consent (untick and save) to erase them.</span></label>
      <fieldset disabled={!p.consent} style={{ border: 0, padding: 0 }} className="grid">
        <div className="row"><div><label>Age</label><input type="number" min="0" max="120" value={p.age} onChange={set("age")} /></div>
          <div><label>Gender</label><Select value={p.gender} onChange={set("gender")}><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></Select></div>
          <div><label>City</label><input value={p.city} onChange={set("city")} /></div></div>
        <div><label>Existing conditions</label><textarea value={p.conditions} onChange={set("conditions")} /></div>
        <div><label>Allergies</label><textarea value={p.allergies} onChange={set("allergies")} /></div>
      </fieldset>
      <button className="btn">Save</button>{msg && <p className="small">{msg}</p>}
    </form>
    <div className="card mt"><h3>Your data</h3><p className="muted small">Download everything we hold about you, or delete your account permanently.</p>
      <div className="row"><button className="btn ghost" onClick={exportData}>Export my data</button><button className="btn danger" onClick={del}>Delete account</button></div></div>
  </>);
}
