"use client";
import { useEffect, useState } from "react";
import { api, inr } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import Select from "@/components/Select";

const blank = { name: "", kind: "hospital", city: "", state: "", tier: 2, type: "private", lat: "", lng: "", specialties: "", services: "", rating: "", accreditation: "", phone: "", address: "", emergency: false, verified: true };

export default function Admin() {
  const user = useRequireAuth("admin");
  const [stats, setStats] = useState(null);
  const [hs, setHs] = useState([]);
  const [users, setUsers] = useState([]);
  const [tr, setTr] = useState([]);
  const [h, setH] = useState(blank);
  const [err, setErr] = useState("");
  const load = () => {
    api("/admin/stats").then(setStats); api("/admin/hospitals").then(setHs); api("/admin/users").then(setUsers);
    api("/treatments").then(setTr).catch(() => {});
  };
  useEffect(() => { if (user) load(); }, [user]); // eslint-disable-line
  if (!user) return <p className="muted">Admin access required. Add your email to ADMIN_EMAILS in backend/.env and sign up with it.</p>;

  const save = async (e) => {
    e.preventDefault(); setErr("");
    try {
      const body = { ...h, tier: +h.tier, lat: +h.lat || null, lng: +h.lng || null, rating: +h.rating || null };
      await api(h.id ? `/admin/hospitals/${h.id}` : "/admin/hospitals", { method: h.id ? "PUT" : "POST", body });
      setH(blank); load();
    } catch (e2) { setErr(e2.message); }
  };
  const edit = (x) => setH({ ...x, specialties: x.specialties.join(", "), services: x.services.join(", "), lat: x.lat ?? "", lng: x.lng ?? "", rating: x.rating ?? "", phone: x.phone ?? "", accreditation: x.accreditation ?? "", state: x.state ?? "", address: x.address ?? "" });
  const price = async (t) => {
    const v = prompt(`Baseline cost for "${t.name}" (₹, tier-1 private, semi-private):`, t.base_cost);
    if (!v) return;
    const src = prompt("Data source for this price (e.g. CGHS 2024 rate list):", "");
    try { await api(`/admin/treatments/${t.id}`, { method: "PUT", body: { base_cost: +v, source: src || undefined } }); load(); } catch (e) { alert(e.message); }
  };
  const set = (k) => (e) => setH({ ...h, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  return (<>
    <h1>Admin portal</h1>
    {stats && <div className="grid g3">{Object.entries(stats).map(([k, v]) => <div className="card" key={k}><div className="big">{v}</div><div className="muted">{k.replace("_", " ")}</div></div>)}</div>}
    <form className="card grid mt" onSubmit={save}><h3>{h.id ? `Edit: ${h.name}` : "Add facility"}</h3>
      <div className="row"><div style={{ flex: 2 }}><label>Name</label><input required value={h.name} onChange={set("name")} /></div>
        <div><label>Kind</label><Select value={h.kind} onChange={set("kind")}><option>hospital</option><option>clinic</option><option>diagnostic</option></Select></div>
        <div><label>Type</label><Select value={h.type} onChange={set("type")}><option>government</option><option>private</option><option>corporate</option></Select></div>
        <div><label>Tier</label><Select value={h.tier} onChange={set("tier")}><option>1</option><option>2</option><option>3</option></Select></div></div>
      <div className="row"><div><label>City</label><input required value={h.city} onChange={set("city")} /></div><div><label>State</label><input value={h.state} onChange={set("state")} /></div>
        <div><label>Latitude</label><input value={h.lat} onChange={set("lat")} /></div><div><label>Longitude</label><input value={h.lng} onChange={set("lng")} /></div>
        <div><label>Rating (1-5)</label><input type="number" step="0.1" min="1" max="5" value={h.rating} onChange={set("rating")} /></div></div>
      <div className="row"><div><label>Specialties (comma separated)</label><input value={h.specialties} onChange={set("specialties")} /></div><div><label>Services (comma separated)</label><input value={h.services} onChange={set("services")} /></div></div>
      <div className="row"><div><label>Accreditation</label><input value={h.accreditation} onChange={set("accreditation")} /></div><div><label>Phone</label><input value={h.phone} onChange={set("phone")} /></div><div><label>Address</label><input value={h.address} onChange={set("address")} /></div></div>
      <div className="row"><label style={{ color: "var(--ink)" }}><input type="checkbox" style={{ width: "auto" }} checked={h.emergency} onChange={set("emergency")} /> 24x7 emergency</label>
        <label style={{ color: "var(--ink)" }}><input type="checkbox" style={{ width: "auto" }} checked={h.verified} onChange={set("verified")} /> Verified (visible to patients)</label></div>
      {err && <p className="err">{err}</p>}<div className="row"><button className="btn">{h.id ? "Update" : "Add"}</button>{h.id && <button type="button" className="btn ghost" onClick={() => setH(blank)}>Cancel</button>}</div></form>
    <div className="card mt" style={{ overflowX: "auto" }}><h3>Facilities (latest 200)</h3><table><tbody>{hs.map((x) => <tr key={x.id}><td>{x.name}<div className="small muted">{x.city} · {x.type} · {x.source}</div></td><td>{x.verified ? <span className="pill ok">verified</span> : <span className="pill medium">hidden</span>}</td>
      <td className="r"><button className="btn sm ghost" onClick={() => edit(x)}>Edit</button> <button className="btn sm danger" onClick={() => confirm("Delete?") && api(`/admin/hospitals/${x.id}`, { method: "DELETE" }).then(load)}>Delete</button></td></tr>)}</tbody></table></div>
    <div className="card mt"><h3>Treatment price baselines</h3><p className="small muted">Tier-1 private, semi-private room. All other prices derive from these.</p>
      <table><tbody>{tr.map((t) => <tr key={t.id}><td>{t.name}<div className="small muted">{t.specialty}</div></td><td className="r"><button className="btn sm ghost" onClick={() => price(t)}>Set price</button></td></tr>)}</tbody></table></div>
    <div className="card mt"><h3>Users</h3><table><tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td><span className="pill">{u.role}</span></td></tr>)}</tbody></table></div>
  </>);
}
