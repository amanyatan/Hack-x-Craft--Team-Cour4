"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Phone, Navigation, CalendarPlus, Star, Clock, Stethoscope } from "lucide-react";
import { getToken } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import BookingModal from "@/components/BookingModal";
import { Mascot } from "page-mascot";

const WS = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/^http/, "ws") + "/ws/voice";
// Mic worklet: 20 ms PCM16 frames (320 samples @ 16 kHz) go straight to the server as binary.
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(320);this.n=0}
process(i){const c=i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){const v=Math.max(-1,Math.min(1,c[k]));this.b[this.n++]=v*32767;
if(this.n===320){this.port.postMessage(this.b.slice().buffer);this.n=0}}return true}}registerProcessor('pcm',P)`;

// the two guides: a female voice (Asha, the nurse) and a male voice (Kamran)
const GUIDES = {
  female: { name: "Asha", label: "Female voice", file: "nurse" },
  male: { name: "Kamran", label: "Male voice", file: "kamran" },
};
const guideMascot = (g, size) => <Mascot key={g.file} directions={`/mascots/${g.file}-directions.webp`} reactions={`/mascots/${g.file}-reactions.webp`} size={size} label={g.name} />;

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
  const [searching, setSearching] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [caps, setCaps] = useState([]);
  const guide = GUIDES[voice];
  const r = useRef({});
  const mutedRef = useRef(false);
  const lastLevel = useRef(0);
  const speakTimer = useRef(null);
  const breakLine = useRef(false);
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
    setErr(""); setFound(null); setSel(null); setSearching(false); setCaps([]); setState("connecting");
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
        if (typeof ev.data !== "string") {
          if (r.current.lastLoud && !r.current.timed) { r.current.timed = true; console.log(`[latency] you stopped -> first audio: ${Math.round(performance.now() - r.current.lastLoud)} ms`); }
          play(ev.data); setSpeaking(true); clearTimeout(speakTimer.current); speakTimer.current = setTimeout(() => setSpeaking(false), 700); return;
        }
        const m = JSON.parse(ev.data);
        if (m.type === "ready") { setState("live"); sendLocation(ws); }
        else if (m.type === "searching") setSearching(true);
        else if (m.type === "places") { setSearching(false); setFound(m); setSel(m.places[0] || null); }
        else if (m.type === "caption") setCaps((c) => { const last = c[c.length - 1]; const text = m.text; const fresh = !last || last.who !== m.who || breakLine.current; breakLine.current = false; return (fresh ? [...c, { who: m.who, text: text.trimStart() }] : [...c.slice(0, -1), { ...last, text: last.text + text }]).slice(-4); });
        else if (m.type === "turn_complete") breakLine.current = true;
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
    r.current = {}; setSearching(false); setSpeaking(false); setState("idle"); setLevel(0); setMuted(false); mutedRef.current = false;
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

  const status = !live ? "" : muted ? "Muted" : speaking ? `${guide.name} is speaking` : "Listening to you";

  return (<>
    {/* ---------- results: appointment section replaces the call screen ---------- */}
    {found ? <>
      <div className="card voicebar ai-bar">
        <span className={`ai-mini ${speaking ? "talk" : ""}`}>{guideMascot(guide, 54)}</span>
        <span><b>{guide.name}</b><span className="small muted" style={{ display: "block" }}>{live ? (muted ? "Muted" : speaking ? "Speaking…" : "Listening — say “something closer” or “a better rated one” to look again") : "Call ended"}</span></span>
        <span style={{ marginLeft: "auto" }}>{live ? controls : <button className="btn sm" onClick={() => { setFound(null); }}>New search</button>}</span>
      </div>
      <h1 className="mt ai-rise">Book an appointment</h1>
      <p className="muted ai-rise" style={{ animationDelay: ".05s" }}>{found.concern ? <>For <b>{found.concern}</b> · </> : null}near {found.searched_near}</p>
      {found.specialty && <div className="card mt ai-rise" style={{ display: "flex", gap: ".7rem", alignItems: "center", animationDelay: ".1s" }}>
        <Stethoscope size={26} color="var(--pri)" /><div><b>Suggested specialist: {found.specialty}</b><div className="small muted">Guidance on whom to see, not a diagnosis. Emergency? Call 108 / 112.</div></div></div>}
      <p className="small muted mt ai-rise" style={{ animationDelay: ".15s" }}>{found.count} option(s) · source: {found.source}. Listings can be incomplete or outdated, so call to confirm.</p>
      <div className="grid g2">
        <div className="grid" style={{ alignContent: "start" }}>{found.places.map((p, i) => (
          <div key={p.name + p.lat} className={`card clinic ai-rise ${sel === p ? "sel" : ""}`} style={{ animationDelay: `${0.2 + i * 0.12}s` }} onClick={() => setSel(p)}>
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
        <div className="ai-rise" style={{ position: "sticky", top: 16, alignSelf: "start", animationDelay: ".3s" }}>{sel && <div className="card"><b>{sel.name}</b>
          <iframe className="map mt" style={{ height: 340 }} title="map"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${sel.lng - 0.012}%2C${sel.lat - 0.008}%2C${sel.lng + 0.012}%2C${sel.lat + 0.008}&layer=mapnik&marker=${sel.lat}%2C${sel.lng}`} />
          <p className="small muted">{sel.address || "Address not listed"} · © OpenStreetMap contributors</p></div>}</div>
      </div>
    </> : <>
      {/* ---------- call screen ---------- */}
      <h1>Ask AI</h1>
      <p className="muted">Talk instead of typing. Your guide understands Hindi, English and other Indian languages, suggests which kind of doctor to see and finds clinics near you. It never diagnoses.</p>

      {state === "idle" && <div className="card ai-start">
        <p className="ai-step-h">1 &nbsp;Choose who you want to talk to</p>
        <div className="ai-voices" role="radiogroup" aria-label="Voice">
          {Object.entries(GUIDES).map(([k, g]) => (
            <div key={k} role="radio" tabIndex={0} aria-checked={voice === k} className={`ai-voice ${voice === k ? "on" : ""}`} onClick={() => setVoice(k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setVoice(k); } }}>
              <span className="ai-mini">{guideMascot(g, 92)}</span>
              <b>{g.name}</b><small>{g.label}</small>
            </div>))}
        </div>
        <p className="ai-step-h">2 &nbsp;Start the call</p>
        <button className="btn ai-go" onClick={start}><Mic size={18} style={{ verticalAlign: "-3px" }} /> Start talking with {guide.name}</button>
        <p className="small muted">Your browser will ask to use the microphone. Allow it, then just speak. Use headphones to avoid echo.</p>
        <p className="ai-step-h">3 &nbsp;Say what you need, for example</p>
        <ul className="ai-eg">
          <li>“मुझे सर्दी और बुखार है, पास में डॉक्टर बताओ”</li>
          <li>“My father has back pain, find an orthopaedic near me”</li>
          <li>“I need a children&apos;s doctor, can you book something?”</li>
        </ul>
        {err && <p className="err mt">{err}</p>}
      </div>}

      {state !== "idle" && <div className="card ai-call">
        <div className={`ai-stage ${speaking ? "talk" : ""} ${live && !muted && !speaking ? "listen" : ""}`}>
          <i /><i /><i />
          <div className="ai-big">{guideMascot(guide, 190)}</div>
        </div>
        <h2 className="ai-name">{guide.name}</h2>
        <p className="ai-status">{state === "connecting" ? `Connecting to ${guide.name}…` : status}</p>
        {searching && <p className="ai-search"><span className="ai-dots"><i /><i /><i /></span>Finding clinics near you…</p>}
        <div className="ai-caps" aria-live="polite">
          {caps.length === 0 && live && <p className="muted small">Say hello. What you say and what {guide.name} says will appear here.</p>}
          {caps.map((c, i) => <p key={i} className={c.who === "you" ? "you" : "ai"}><small>{c.who === "you" ? "You" : guide.name}</small>{c.text}</p>)}
        </div>
        {controls}
        {err && <p className="err mt">{err}</p>}
      </div>}
      <p className="small muted mt">Audio is streamed to Google Gemini for processing and captions are not stored. Emergency? Call 108 / 112.</p>
    </>}
    {found && err && <p className="err mt">{err}</p>}
    {booking && <BookingModal clinic={booking} concern={found?.concern} defaultName={user.name} onClose={() => setBooking(null)} />}
  </>);
}
