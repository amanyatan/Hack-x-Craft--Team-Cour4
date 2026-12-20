"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "./AuthProvider";

export default function AuthForm({ mode }) {
  const signup = mode === "signup";
  const { login } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const gbtn = useRef(null);

  const done = (r) => { login(r); router.push("/dashboard"); };

  useEffect(() => {
    let cancelled = false;
    api("/config").then(({ googleClientId }) => {
      if (!googleClientId || cancelled) return;
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (resp) => api("/auth/google", { method: "POST", body: { credential: resp.credential } }).then(done).catch((e) => setErr(e.message)),
        });
        if (gbtn.current) window.google.accounts.id.renderButton(gbtn.current, { theme: "outline", size: "large", width: 320, text: signup ? "signup_with" : "signin_with" });
      };
      document.body.appendChild(s);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { done(await api(`/auth/${signup ? "register" : "login"}`, { method: "POST", body: f })); }
    catch (e2) { setErr(e2.message); setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="card" style={{ maxWidth: 400, margin: "2rem auto" }}>
      <h2>{signup ? "Create your account" : "Welcome back"}</h2>
      <form onSubmit={submit} className="grid">
        {signup && <div><label>Name</label><input value={f.name} onChange={set("name")} required /></div>}
        <div><label>Email</label><input type="email" value={f.email} onChange={set("email")} required /></div>
        <div><label>Password {signup && "(8+ characters)"}</label><input type="password" value={f.password} onChange={set("password")} minLength={signup ? 8 : 1} required /></div>
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy}>{signup ? "Sign up" : "Log in"}</button>
      </form>
      <div ref={gbtn} style={{ marginTop: "1rem", display: "flex", justifyContent: "center" }} />
      <p className="small muted center mt">{signup ? <>Have an account? <Link href="/login">Log in</Link></> : <>New here? <Link href="/signup">Sign up</Link></>}</p>
    </div>
  );
}
