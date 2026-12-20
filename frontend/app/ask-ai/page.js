"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Phone, Navigation } from "lucide-react";
import { getToken } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";

const WS = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/^http/, "ws") + "/ws/voice";
const WORKLET = `class P extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('pcm',P)`;

const b64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

export default function AskAI() {
  const user = useRequireAuth();
  const [state, setState] = useState("idle"); // idle | connecting | live
  const [voice, setVoice] = useState("female");
  const [muted, setMuted] = useState(false);
  const [lines, setLines] = useState([]);
  const [err, setErr] = useState("");
  const [level, setLevel] = useState(0);
  const [found, setFound] = useState(null); // latest nearby-doctors result from the agent
  const [sel, setSel] = useState(null);
  const r = useRef({}); // ws, mic ctx, play ctx, stream, nextTime, sources
  const mutedRef = useRef(false);
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [lines]);
  useEffect(() => () => stop(), []); // eslint-disable-line

  const addText = (who, text) => setLines((l) => (l.length && l[l.length - 1].who === who && !l[l.length - 1].done ? [...l.slice(0, -1), { ...l[l.length - 1], text: l[l.length - 1].text + text }] : [...l, { who, text }]));
  const closeTurn = () => setLines((l) => l.map((x) => ({ ...x, done: true })));

  const play = (data) => {
    const { play: ctx } = r.current; if (!ctx) return;
    const i16 = new Int16Array(unb64(data)), f = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) f[i] = i16[i] / 32768;
    const buf = ctx.createBuffer(1, f.length, 24000); buf.copyToChannel(f, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
    const t = Math.max(ctx.currentTime + 0.02, r.current.next || 0); src.start(t); r.current.next = t + buf.duration;
    (r.current.srcs ||= new Set()).add(src); src.onended = () => r.current.srcs?.delete(src);
  };
  const flush = () => { r.current.srcs?.forEach((s) => { try { s.stop(); } catch {} }); r.current.srcs?.clear(); r.current.next = 0; };

  // Optional: share GPS so "near me" works. Denied or unavailable is fine, the agent will ask for a city instead.
  const sendLocation = (ws) => navigator.geolocation?.getCurrentPosition(
    (p) => ws.readyState === 1 && ws.send(JSON.stringify({ type: "location", lat: p.coords.latitude, lng: p.coords.longitude })),
    () => {}, { timeout: 8000, maximumAge: 300000 });

  const start = async () => {
    setErr(""); setLines([]); setFound(null); setSel(null); setState("connecting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      const mic = new AudioContext({ sampleRate: 16000 });
      await mic.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" })));
      const playCtx = new AudioContext({ sampleRate: 24000 });
      const ws = new WebSocket(`${WS}?voice=${voice}&token=${encodeURIComponent(getToken())}`);
      r.current = { ws, mic, play: playCtx, stream };
      playCtx.resume(); mic.resume();

      const node = new AudioWorkletNode(mic, "pcm");
      mic.createMediaStreamSource(stream).connect(node);
      node.port.onmessage = (e) => {
        const f = e.data; let sum = 0;
        for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
        setLevel(Math.min(1, Math.sqrt(sum / f.length) * 6));
        if (mutedRef.current || ws.readyState !== 1) return;
        const i16 = new Int16Array(f.length);
        for (let i = 0; i < f.length; i++) i16[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
        ws.send(JSON.stringify({ type: "audio", data: b64(i16.buffer) }));
      };
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.type === "ready") { setState("live"); sendLocation(ws); }
        else if (m.type === "places") { setFound(m); setSel(m.places[0] || null); }
        else if (m.type === "audio") play(m.data);
        else if (m.type === "interrupted") flush();
        else if (m.type === "user_text") addText("You", m.text);
        else if (m.type === "agent_text") addText("Asha", m.text);
        else if (m.type === "turn_complete") closeTurn();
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
  return (<>
    <h1>Ask AI</h1>
    <p className="muted">Talk to Asha, your healthcare guide, in Hindi, English, Marathi, Gujarati, Bengali, Malayalam and more. She suggests which specialist to see — she does not diagnose.</p>
    <div className="card center">
      <div className={`orb ${live ? "" : "idle"}`} style={{ transform: `scale(${1 + level * 0.25})` }}>{live ? (muted ? <MicOff size={48} /> : <Mic size={48} />) : <Mic size={48} />}</div>
      <p className="muted">{state === "idle" ? "Tap start and allow the microphone" : state === "connecting" ? "Connecting…" : muted ? "Muted" : "Listening — just speak"}</p>
      {state === "idle" && <div className="row" style={{ justifyContent: "center" }}>
        <div style={{ flex: "0 0 180px" }}><label>Voice</label><select value={voice} onChange={(e) => setVoice(e.target.value)}><option value="female">Female</option><option value="male">Male</option></select></div>
        <button className="btn" onClick={start}>Start talking</button></div>}
      {state !== "idle" && <div className="row" style={{ justifyContent: "center" }}>
        <button className="btn ghost" onClick={mute} disabled={!live}>{muted ? "Unmute" : "Mute"}</button>
        <button className="btn danger" onClick={stop}><PhoneOff size={15} style={{ verticalAlign: "-2px" }} /> End</button></div>}
      {err && <p className="err mt">{err}</p>}
    </div>
    {lines.length > 0 && <div className="card mt"><h3>Conversation</h3><div className="transcript">
      {lines.map((l, i) => <div key={i} className={`msg ${l.who === "You" ? "user" : "assistant"}`}><small style={{ opacity: 0.7 }}>{l.who}</small><br />{l.text}</div>)}<div ref={endRef} /></div></div>}
    {found && <div className="card mt"><h3>Care near {found.searched_near}{found.specialty ? ` · ${found.specialty}` : ""}</h3>
      <p className="small muted">Source: {found.source}. Listings can be incomplete or outdated — call to confirm.</p>
      <div className="grid g2">
        <div className="grid" style={{ alignContent: "start" }}>{found.places.map((p) => (
          <div key={p.name + p.lat} className="card" style={sel === p ? { borderColor: "var(--pri)" } : undefined} onClick={() => setSel(p)}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}><b>{p.name}</b><span className="small muted">{p.distance_km} km</span></div>
            <div><span className="pill">{p.kind}</span>{p.rating && <span className="pill">⭐ {p.rating}</span>}</div>
            {p.specialty && <p className="small">{p.specialty}</p>}
            {p.doctors?.length > 0 && <p className="small muted">{p.doctors.join(" · ")}</p>}
            {p.address && <p className="small muted">{p.address}</p>}{p.hours && <p className="small muted">🕒 {p.hours}</p>}
            <div className="row mt" style={{ gap: ".4rem" }}>
              {p.phone ? <a className="btn sm" href={`tel:${p.phone.split(/[;,]/)[0].replace(/[^\d+]/g, "")}`}><Phone size={13} style={{ verticalAlign: "-2px" }} /> {p.phone}</a> : <span className="small muted">Phone not listed</span>}
              <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}><Navigation size={13} style={{ verticalAlign: "-2px" }} /> Directions</a>
            </div></div>))}</div>
        <div style={{ position: "sticky", top: 16, alignSelf: "start" }}>{sel && <><iframe className="map" style={{ height: 320 }} title="map"
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${sel.lng - 0.012}%2C${sel.lat - 0.008}%2C${sel.lng + 0.012}%2C${sel.lat + 0.008}&layer=mapnik&marker=${sel.lat}%2C${sel.lng}`} />
          <p className="small muted">{sel.name} · © OpenStreetMap contributors</p></>}</div>
      </div></div>}
    <p className="small muted mt">Use headphones to avoid echo. Audio is streamed to Google Gemini for processing. In an emergency call 108 / 112.</p>
  </>);
}
