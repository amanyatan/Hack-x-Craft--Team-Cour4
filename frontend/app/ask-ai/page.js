"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Phone, Navigation, CalendarPlus, Star, Clock, Stethoscope } from "lucide-react";
import { getToken } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import BookingModal from "@/components/BookingModal";
import Select from "@/components/Select";

const WS = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/^http/, "ws") + "/ws/voice";
// Mic worklet: 20 ms PCM16 frames (320 samples @ 16 kHz) go straight to the server as binary.
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(320);this.n=0}
process(i){const c=i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){const v=Math.max(-1,Math.min(1,c[k]));this.b[this.n++]=v*32767;
if(this.n===320){this.port.postMessage(this.b.slice().buffer);this.n=0}}return true}}registerProcessor('pcm',P)`;

export default function AskAI() {
  const user = useRequireAuth();
  const [state, setState] = useState("idle"); // idle | connecting | live
  const [voice, setVoice] = useState("female");
  const [muted, setMuted] = useState(false);
  const [err, setErr] = useState("");
  const [level, setLevel] = useState(0);
  const [found, setFound] = useState(null);
  const [sel, setSel] = useState(null);
  const [booking, setBooking] = useState(null);
  const r = useRef({});
  const mutedRef = useRef(false);
  const lastLevel = useRef(0);
  useEffect(() => () => stop(), []); // eslint-disable-line

  const play = (buf) => {
    const ctx = r.current.play; if (!ctx) return;
    const i16 = new Int16Array(buf), f = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) f[i] = i16[i] / 32768;
    const ab = ctx.createBuffer(1, f.length, 24000); ab.copyToChannel(f, 0);
    const src = ctx.createBufferSource(); src.buffer = ab; src.connect(ctx.destination);
    const t = Math.max(ctx.currentTime + 0.01, r.current.next || 0); src.start(t); r.current.next = t + ab.duration;
    (r.current.srcs ||= new Set()).add(src); src.onended = () => r.current.srcs?.delete(src);
  };
  const flush = () => { r.current.srcs?.forEach((s) => { try { s.stop(); } catch {} }); r.current.srcs?.clear(); r.current.next = 0; };

  const sendLocation = (ws) => navigator.geolocation?.getCurrentPosition(
    (p) => ws.readyState === 1 && ws.send(JSON.stringify({ type: "location", lat: p.coords.latitude, lng: p.coords.longitude })),
    () => {}, { timeout: 8000, maximumAge: 300000 });

  const start = async () => {
    setErr(""); setFound(null); setSel(null); setState("connecting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      const mic = new AudioContext({ sampleRate: 16000, latencyHint: "interactive" });
      const playCtx = new AudioContext({ sampleRate: 24000, latencyHint: "interactive" });
      const ws = new WebSocket(`${WS}?voice=${voice}&token=${encodeURIComponent(getToken())}`);
      ws.binaryType = "arraybuffer";
      r.current = { ws, mic, play: playCtx, stream };
      playCtx.resume(); mic.resume();
      await mic.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" })));
      const node = new AudioWorkletNode(mic, "pcm");
      mic.createMediaStreamSource(stream).connect(node);
      node.port.onmessage = (e) => {
        if (mutedRef.current || ws.readyState !== 1) return;
        const a = new Int16Array(e.data); let pk = 0; for (let i = 0; i < a.length; i += 8) pk = Math.max(pk, Math.abs(a[i]));
        if (pk > 1500) { r.current.lastLoud = performance.now(); r.current.timed = false; }
        ws.send(e.data);
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data !== "string") { if (r.current.lastLoud && !r.current.timed) { r.current.timed = true; console.log(`[latency] you stopped -> Asha's first audio: ${Math.round(performance.now() - r.current.lastLoud)} ms`); } play(ev.data); const now = performance.now(); if (now - lastLevel.current > 80) { lastLevel.current = now; setLevel(0.6); setTimeout(() => setLevel(0), 120); } return; }
        const m = JSON.parse(ev.data);
        if (m.type === "ready") { setState("live"); sendLocation(ws); }
        else if (m.type === "places") { setFound(m); setSel(m.places[0] || null); }
        else if (m.type === "interrupted") flush();
        else if (m.type === "error") { setErr(m.message); stop(); }
      };
      ws.onclose = () => stop();
      ws.onerror = () => { setErr("Could not reach the voice server"); stop(); };
    } catch (e) { setErr(e.name === "NotAllowedError" ? "Microphone permission denied" : e.message); stop(); }
  };

  const stop = () => {
    const c = r.current;
    try { c.ws?.close(); } catch {}
    c.stream?.getTracks().forEach((t) => t.stop());
    try { c.mic?.close(); } catch {}
    try { c.play?.close(); } catch {}
    r.current = {}; setState("idle"); setLevel(0); setMuted(false); mutedRef.current = false;
  };
  const mute = () => { mutedRef.current = !muted; setMuted(!muted); };
  if (!user) return null;
  const live = state === "live";

  const controls = (
    <div className="row" style={{ justifyContent: "center" }}>
      <button className="btn ghost" onClick={mute} disabled={!live}>{muted ? <><MicOff size={15} style={{ verticalAlign: "-2px" }} /> Unmute</> : <><Mic size={15} style={{ verticalAlign: "-2px" }} /> Mute</>}</button>
      <button className="btn danger" onClick={stop}><PhoneOff size={15} style={{ verticalAlign: "-2px" }} /> End call</button>
    </div>
  );

  return (<>
    {/* ---------- results: appointment section replaces the call screen ---------- */}
    {found ? <>
      <div className="card voicebar">
        <span className={`dot ${live ? "" : "off"}`} /><span className="small">{live ? (muted ? "Muted" : "Asha is listening — keep talking to refine") : "Call ended"}</span>
        <span style={{ marginLeft: "auto" }}>{live ? controls : <button className="btn sm" onClick={() => { setFound(null); }}>New search</button>}</span>
      </div>
      <h1 className="mt">Book an appointment</h1>
      <p className="muted">{found.concern ? <>For <b>{found.concern}</b> · </> : null}near {found.searched_near}</p>
      {found.specialty && <div className="card mt" style={{ display: "flex", gap: ".7rem", alignItems: "center" }}>
        <Stethoscope size={26} color="var(--pri)" /><div><b>Suggested specialist: {found.specialty}</b><div className="small muted">Guidance on whom to see, not a diagnosis. Emergency? Call 108 / 112.</div></div></div>}
      <p className="small muted mt">{found.count} option(s) · source: {found.source}. Listings can be incomplete or outdated, so call to confirm.</p>
      <div className="grid g2">
        <div className="grid" style={{ alignContent: "start" }}>{found.places.map((p) => (
          <div key={p.name + p.lat} className={`card clinic ${sel === p ? "sel" : ""}`} onClick={() => setSel(p)}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}><b>{p.name}</b><span className="small muted">{p.distance_km} km</span></div>
            <div><span className="pill">{p.kind}</span>{p.rating && <span className="pill"><Star size={11} style={{ verticalAlign: "-1px" }} /> {p.rating}</span>}{p.source !== "OpenStreetMap" && <span className="pill medium">demo data</span>}</div>
            {p.specialty && <p className="small">{p.specialty}</p>}
            {p.doctors?.length > 0 && <p className="small muted">👩‍⚕️ {p.doctors.join(" · ")}</p>}
            {p.address && <p className="small muted">📍 {p.address}</p>}
            {p.hours && <p className="small muted"><Clock size={12} style={{ verticalAlign: "-1px" }} /> {p.hours}</p>}
            <p className="small">{p.phone ? <>📞 <b>{p.phone}</b></> : <span className="muted">📞 Phone not listed</span>}</p>
            <div className="row mt" style={{ gap: ".4rem" }}>
              <button className="btn sm" onClick={(e) => { e.stopPropagation(); setBooking(p); }}><CalendarPlus size={13} style={{ verticalAlign: "-2px" }} /> Book appointment</button>
              {p.phone && <a className="btn sm ghost" onClick={(e) => e.stopPropagation()} href={`tel:${p.phone.split(/[;,]/)[0].replace(/[^\d+]/g, "")}`}><Phone size={13} style={{ verticalAlign: "-2px" }} /> Call</a>}
              <a className="btn sm ghost" onClick={(e) => e.stopPropagation()} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}><Navigation size={13} style={{ verticalAlign: "-2px" }} /> Directions</a>
            </div></div>))}</div>
        <div style={{ position: "sticky", top: 16, alignSelf: "start" }}>{sel && <div className="card"><b>{sel.name}</b>
          <iframe className="map mt" style={{ height: 340 }} title="map"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${sel.lng - 0.012}%2C${sel.lat - 0.008}%2C${sel.lng + 0.012}%2C${sel.lat + 0.008}&layer=mapnik&marker=${sel.lat}%2C${sel.lng}`} />
          <p className="small muted">{sel.address || "Address not listed"} · © OpenStreetMap contributors</p></div>}</div>
      </div>
    </> : <>
      {/* ---------- call screen: voice only, no chat text ---------- */}
      <h1>Ask AI</h1>
      <p className="muted">Talk to Asha, your healthcare guide, in Hindi, English, Marathi, Gujarati, Bengali, Malayalam and more. She suggests which specialist to see and finds clinics near you — she does not diagnose.</p>
      <div className="card center">
        <div className={`orb ${live ? "" : "idle"}`} style={{ transform: `scale(${1 + level * 0.25})` }}>{live && muted ? <MicOff size={48} /> : <Mic size={48} />}</div>
        <p className="muted">{state === "idle" ? "Tap start and allow the microphone" : state === "connecting" ? "Connecting…" : muted ? "Muted" : "Listening — just speak"}</p>
        {state === "idle" && <div className="row" style={{ justifyContent: "center" }}>
          <div style={{ flex: "0 0 180px" }}><label>Voice</label><Select value={voice} onChange={(e) => setVoice(e.target.value)}><option value="female">Female</option><option value="male">Male</option></Select></div>
          <button className="btn" onClick={start}>Start talking</button></div>}
        {state !== "idle" && controls}
        {err && <p className="err mt">{err}</p>}
      </div>
      <p className="small muted mt">Try: “मुझे सर्दी और बुखार है, पास में डॉक्टर बताओ”. Use headphones to avoid echo. Audio is streamed to Google Gemini for processing. Emergency? Call 108 / 112.</p>
    </>}
    {found && err && <p className="err mt">{err}</p>}
    {booking && <BookingModal clinic={booking} concern={found?.concern} defaultName={user.name} onClose={() => setBooking(null)} />}
  </>);
}
