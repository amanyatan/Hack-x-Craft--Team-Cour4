"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, WifiOff } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "./AuthProvider";

export default function AuthForm({ mode }) {
  const signup = mode === "signup";
  const { login } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [google, setGoogle] = useState(false);   // the Google button is on screen
  const [offline, setOffline] = useState(false); // the server could not be reached at all
  const gbtn = useRef(null);

  const done = (r) => { login(r); router.push("/dashboard"); };

  useEffect(() => {
    let cancelled = false;
    api("/config").then(({ googleClientId }) => {
      if (!googleClientId || cancelled) return;
      const draw = () => {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (resp) => api("/auth/google", { method: "POST", body: { credential: resp.credential } }).then(done).catch((e) => setErr(e.message)),
        });
        if (gbtn.current) { gbtn.current.innerHTML = ""; window.google.accounts.id.renderButton(gbtn.current, { theme: "outline", size: "large", shape: "pill", width: 336, text: signup ? "signup_with" : "signin_with" }); setGoogle(true); }
      };
      if (window.google?.accounts?.id) return draw(); // the Google script is already on the page
      let s = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (!s) { s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; document.body.appendChild(s); }
      s.addEventListener("load", () => { if (!cancelled) draw(); });
    }).catch(() => { if (!cancelled) setOffline(true); });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { done(await api(`/auth/${signup ? "register" : "login"}`, { method: "POST", body: f })); }
    catch (e2) { setErr(e2.message === "Failed to fetch" ? "Could not reach the server. Check your connection and try again in a moment." : e2.message); setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="auth-card">
      <h1>{signup ? "Create your account" : "Welcome back"}</h1>
      <p className="muted">{signup ? "Free to start. Your health, costs and reminders in one calm place." : "Log in to see your dashboard, reports and reminders."}</p>

      <div ref={gbtn} className="auth-google" />
      {google && <div className="auth-or"><span>or continue with email</span></div>}
      {offline && <p className="auth-off"><WifiOff size={15} /> Cannot reach the server right now, so Google sign-in is not shown. It may be waking up: wait a few seconds and refresh.</p>}

      <form onSubmit={submit} className="auth-form">
        {signup && <div><label htmlFor="au-name">Name</label><input id="au-name" autoComplete="name" value={f.name} onChange={set("name")} required /></div>}
        <div><label htmlFor="au-mail">Email</label><input id="au-mail" type="email" autoComplete="email" value={f.email} onChange={set("email")} required /></div>
        <div><label htmlFor="au-pw">Password{signup && <span className="muted"> (8+ characters)</span>}</label>
          <div className="auth-pw"><input id="au-pw" type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} value={f.password} onChange={set("password")} minLength={signup ? 8 : 1} required />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn auth-go" disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Log in"}</button>
      </form>
      <p className="small muted center" style={{ margin: 0 }}>{signup ? <>Have an account? <Link href="/login">Log in</Link></> : <>New here? <Link href="/signup">Create an account</Link></>}</p>
    </div>
  );
}
