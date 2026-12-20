"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

export default function Assistant() {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState([{ role: "assistant", content: "Hi! Tell me your symptoms or what you need (English or हिन्दी). I can suggest which specialist to see and where to find care. I can't diagnose." }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sugg, setSugg] = useState([]);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const send = async (e) => {
    e.preventDefault();
    const m = text.trim(); if (!m || busy) return;
    setText(""); setMsgs((x) => [...x, { role: "user", content: m }]); setBusy(true);
    try {
      const r = await api("/assistant", { method: "POST", body: { message: m } });
      setMsgs((x) => [...x, { role: "assistant", content: r.reply, emergency: r.emergency }]); setSugg(r.suggestions);
    } catch (e2) { setMsgs((x) => [...x, { role: "assistant", content: "Error: " + e2.message }]); }
    setBusy(false);
  };
  return (<>
    <h1>Healthcare assistant</h1>
    <p className="muted small">Navigation help only — not a diagnosis. {user ? "Your chats are saved to your account." : "Log in to save chat history."}</p>
    <div className="card">
      <div className="chat">{msgs.map((m, i) => <div key={i} className={`msg ${m.role}`} style={m.emergency ? { border: "2px solid #c62828" } : undefined}>{m.content}</div>)}<div ref={end} /></div>
      <form onSubmit={send} className="row mt"><div><input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. मुझे बुखार और जोड़ों में दर्द है / fever and joint pain" /></div><button className="btn" disabled={busy}>{busy ? "…" : "Send"}</button></form>
    </div>
    {sugg.length > 0 && <div className="card mt"><h3>Suggested next steps</h3>
      {sugg.map((s) => <div key={s.specialty} style={{ marginBottom: ".6rem" }}><b>{s.specialty}</b> — <Link href={`/hospitals?specialty=${encodeURIComponent(s.specialty)}`}>find hospitals</Link>
        <div>{s.treatments.map((t) => <Link key={t.id} href={`/estimate?t=${t.id}`} className="pill">{t.name} · cost</Link>)}</div></div>)}</div>}
  </>);
}
