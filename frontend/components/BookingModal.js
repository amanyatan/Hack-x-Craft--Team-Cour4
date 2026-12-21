"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

const pad = (n) => String(n).padStart(2, "0");
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function BookingModal({ clinic, concern, defaultName, defaultDate, defaultTime, onClose }) {
  const tomorrow = new Date(Date.now() + 864e5);
  const [f, setF] = useState({ date: defaultDate || local(tomorrow), time: defaultTime || "10:00", patient_name: defaultName || "", note: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await api("/appointments", { method: "POST", body: {
        clinic_name: clinic.name, specialty: clinic.specialty, concern, phone: clinic.phone, address: clinic.address, lat: clinic.lat, lng: clinic.lng,
        scheduled_at: new Date(`${f.date}T${f.time}`).toISOString(), patient_name: f.patient_name, note: f.note } });
      setDone(true);
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="card modal" onClick={(e) => e.stopPropagation()}>
        {done ? <>
          <h2>✅ Appointment saved</h2>
          <p>{clinic.name} · {new Date(`${f.date}T${f.time}`).toLocaleString()}</p>
          <p className="muted small">This is a request saved in your account with a reminder. <b>Please call the clinic to confirm the slot</b>{clinic.phone ? <>: <a href={`tel:${clinic.phone.replace(/[^\d+]/g, "")}`}>{clinic.phone}</a></> : "."}</p>
          <div className="row mt"><Link className="btn" href="/appointments">My appointments</Link><button className="btn ghost" onClick={onClose}>Close</button></div>
        </> : <form onSubmit={submit} className="grid">
          <h2>Book appointment</h2>
          <p className="muted small">{clinic.name}{clinic.address ? ` · ${clinic.address}` : ""}</p>
          <div className="row"><div><label>Date</label><input type="date" min={local(new Date())} value={f.date} onChange={set("date")} required /></div>
            <div><label>Time</label><input type="time" value={f.time} onChange={set("time")} required /></div></div>
          <div><label>Patient name</label><input value={f.patient_name} onChange={set("patient_name")} required /></div>
          <div><label>Note for the clinic (optional)</label><input value={f.note} onChange={set("note")} placeholder={concern || "e.g. fever since 2 days"} /></div>
          {err && <p className="err">{err}</p>}
          <div className="row"><button className="btn" disabled={busy}>Confirm request</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
        </form>}
      </div>
    </div>
  );
}
