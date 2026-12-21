"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Phone } from "lucide-react";
import { getToken } from "@/lib/api";

const WS = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/^http/, "ws") + "/ws/voice";
// Mic worklet: 20 ms PCM16 frames (320 samples @ 16 kHz) go straight to the server as binary.
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(320);this.n=0}
process(i){const c=i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){const v=Math.max(-1,Math.min(1,c[k]));this.b[this.n++]=v*32767;
if(this.n===320){this.port.postMessage(this.b.slice().buffer);this.n=0}}return true}}registerProcessor('pcm',P)`;

// Self-contained voice call. `query` = extra URL params for /ws/voice, e.g. "report=3&compare=2&lang=hi".
export default function VoiceCall({ query, label = "Start voice explanation", disabled }) {
  const [state, setState] = useState("idle"); // idle | connecting | live
  const [muted, setMuted] = useState(false);
  const [err, setErr] = useState("");
  const [level, setLevel] = useState(0);
  const r = useRef({});
  const mutedRef = useRef(false);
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

  const start = async () => {
    setErr(""); setState("connecting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      const mic = new AudioContext({ sampleRate: 16000, latencyHint: "interactive" });
      const playCtx = new AudioContext({ sampleRate: 24000, latencyHint: "interactive" });
      const ws = new WebSocket(`${WS}?voice=female&${query}&token=${encodeURIComponent(getToken())}`);
      ws.binaryType = "arraybuffer";
      r.current = { ws, mic, play: playCtx, stream };
      playCtx.resume(); mic.resume();
      await mic.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" })));
      const node = new AudioWorkletNode(mic, "pcm");
      mic.createMediaStreamSource(stream).connect(node);
      node.port.onmessage = (e) => { if (!mutedRef.current && ws.readyState === 1) ws.send(e.data); };
      let last = 0;
      ws.onmessage = (ev) => {
        if (typeof ev.data !== "string") { play(ev.data); const n = performance.now(); if (n - last > 80) { last = n; setLevel(1); setTimeout(() => setLevel(0), 120); } return; }
        const m = JSON.parse(ev.data);
        if (m.type === "ready") setState("live");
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
  const toggleMute = () => { mutedRef.current = !muted; setMuted(!muted); };

  return (
    <div className="center" style={{ padding: "1rem 0" }}>
      <div style={{ width: 110, height: 110, margin: "0 auto 1rem", borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, var(--pri2), var(--pri))", transform: `scale(${1 + level * 0.12})`, transition: "transform .12s", opacity: state === "idle" ? 0.55 : 1, boxShadow: state === "live" ? "0 0 0 10px rgba(11,122,117,.15)" : "none" }} />
      <p className="muted">{state === "idle" ? "Tap start and listen. You can interrupt and ask questions." : state === "connecting" ? "Connecting…" : muted ? "Muted" : "Asha is explaining your report, speak any time"}</p>
      {err && <p className="err">{err}</p>}
      {state === "idle" ? <button className="btn" onClick={start} disabled={disabled}><Phone size={15} style={{ verticalAlign: "-2px" }} /> {label}</button>
        : <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn ghost" onClick={toggleMute} disabled={state !== "live"}>{muted ? <><MicOff size={15} style={{ verticalAlign: "-2px" }} /> Unmute</> : <><Mic size={15} style={{ verticalAlign: "-2px" }} /> Mute</>}</button>
          <button className="btn danger" onClick={stop}><PhoneOff size={15} style={{ verticalAlign: "-2px" }} /> End call</button></div>}
    </div>
  );
}
