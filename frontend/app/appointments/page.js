"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Phone, Navigation } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";

const tone = { requested: "medium", confirmed: "ok", completed: "ok", cancelled: "high" };

export default function Appointments() {
  const user = useRequireAuth();
  const [rows, setRows] = useState(null);
  const load = () => api("/appointments").then(setRows).catch(() => setRows([]));
  useEffect(() => { if (user) load(); }, [user]); // eslint-disable-line
  if (!user) return null;
  const set = (a, status) => api(`/appointments/${a.id}`, { method: "PATCH", body: { status } }).then(load);
  const del = (a) => confirm("Delete this appointment?") && api(`/appointments/${a.id}`, { method: "DELETE" }).then(load);
  const now = Date.now();
  const up = (rows || []).filter((a) => new Date(a.scheduled_at) >= now && a.status !== "cancelled"), past = (rows || []).filter((a) => !up.includes(a));

  const Card = ({ a }) => (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}><b>{a.clinic_name}</b><span className={`pill ${tone[a.status]}`}>{a.status}</span></div>
      <p><b>{new Date(a.scheduled_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</b>{a.patient_name && <span className="muted"> · {a.patient_name}</span>}</p>
      {(a.concern || a.specialty) && <p className="small muted">{[a.concern, a.specialty].filter(Boolean).join(" · ")}</p>}
      {a.address && <p className="small muted">{a.address}</p>}{a.note && <p className="small">“{a.note}”</p>}
      <div className="row mt" style={{ gap: ".4rem" }}>
        {a.phone && <a className="btn sm" href={`tel:${a.phone.replace(/[^\d+]/g, "")}`}><Phone size={13} style={{ verticalAlign: "-2px" }} /> Call to confirm</a>}
        {a.lat && <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}`}><Navigation size={13} style={{ verticalAlign: "-2px" }} /> Directions</a>}
        {a.status === "requested" && <button className="btn sm ghost" onClick={() => set(a, "confirmed")}>Mark confirmed</button>}
        {["requested", "confirmed"].includes(a.status) && <button className="btn sm ghost" onClick={() => set(a, "cancelled")}>Cancel</button>}
        <button className="btn sm ghost" onClick={() => del(a)}>Delete</button></div>
    </div>
  );
  return (<>
    <h1>My appointments</h1>
    <p className="muted">Requests you book from <Link href="/ask-ai">Ask AI</Link> appear here. Always call the clinic to confirm the slot.</p>
    {rows === null ? <p className="muted">Loading…</p> : !rows.length ? <div className="card mt center"><p>No appointments yet.</p><Link className="btn" href="/ask-ai">Talk to Ask AI</Link></div> : <>
      <h2 className="mt">Upcoming</h2>{up.length ? <div className="grid g2">{up.map((a) => <Card key={a.id} a={a} />)}</div> : <p className="muted">Nothing upcoming.</p>}
      {past.length > 0 && <><h2 className="mt">Past & cancelled</h2><div className="grid g2">{past.map((a) => <Card key={a.id} a={a} />)}</div></>}</>}
  </>);
}
