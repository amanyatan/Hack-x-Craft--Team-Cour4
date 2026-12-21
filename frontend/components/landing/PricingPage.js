"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { Building2, Check, HeartHandshake, Hospital, Landmark, ShieldCheck, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { PageShell, Reveal } from "./Marketing";

// Launch prices in rupees, GST included. Billing is not switched on yet: during the pilot every feature is free (see the notice on the page).
const FAMILY = [
  { id: "free", name: "Free", blurb: "For anyone who wants to plan care and costs.", m: 0, y: 0, cta: "Start free", href: "/signup",
    items: ["Cost estimator and hospital comparison", "Find a doctor and nearby clinics", "Text assistant and emergency help", "Medical expense calendar", "3 report summaries a month", "15 minutes of voice assistant a month"] },
  { id: "plus", name: "Plus", blurb: "For one person who wants voice help and reminders.", m: 199, y: 1999, pop: true, cta: "Join the waitlist", kind: "plus",
    items: ["Everything in Free", "Voice assistant, 120 minutes a month", "Unlimited report summaries", "Past reports, comparisons and saved conversations", "1 medicine reminder call a day", "10 Indian languages"] },
  { id: "family", name: "Family Care", blurb: "For children who live away from their parents.", m: 449, y: 4499, cta: "Join the waitlist", kind: "family",
    items: ["Everything in Plus", "Safety check-in calls every 12 or 24 hours", "Your emergency contact is called if three tries are missed", "Up to 4 medicine reminder calls a day", "300 minutes of voice assistant a month", "Priority support"] },
];
const ORGS = [
  { kind: "clinic", icon: Hospital, name: "Clinic Connect", blurb: "For clinics and small hospitals.", price: "₹2,999", per: "per location a month", note: "Free for the first 3 months for our first 10 clinics.",
    items: ["A verified profile with your real fees and timings", "Appointment and follow-up reminder calls to your patients, 300 a month", "Outcome and cost data shown the way patients compare it", "Extra calls ₹4 each"] },
  { kind: "clinic", icon: Building2, name: "Hospital Pro", blurb: "For hospitals and diagnostic chains.", price: "₹14,999", per: "per hospital a month", pop: true, note: "Pilot at one hospital first.",
    items: ["Everything in Clinic Connect", "2,000 follow-up calls a month, for example after discharge", "Dashboard of calls, answers and patients who need a call back", "Data export and a named contact"] },
  { kind: "organisation", icon: Users, name: "Employers, insurers and programmes", blurb: "For companies, insurers, NGOs and health missions.", price: "From ₹149", per: "per member a year, minimum 500 members", note: "A 3 month pilot for 500 members is ₹49,999.",
    items: ["Voice help and reminders in the member's language", "A monthly wellbeing call", "Safety check-ins for senior members", "A summary report with no personal health details"] },
];
const FAQ = [
  ["Do I have to pay now?", "No. Billing is not switched on. During the pilot every feature is free. Join the waitlist and we will tell you before any plan starts, and the price above is what you would pay."],
  ["Why do plans with phone calls cost more?", "Every call is a real phone call placed by a voice agent, and calls are the most expensive part of running the service. Plans include a fair amount of calls and the price covers them."],
  ["Will hospitals be able to pay to rank higher?", "No. Rankings come only from cost, results, distance and experience. Clinics pay for tools like reminders and a verified profile, never for a better position."],
  ["Is emergency help ever behind a paywall?", "Never. Emergency numbers, emergency word alerts and nearby 24x7 facilities are free for everyone."],
  ["What happens to my health data?", "It is stored only with your consent and you can delete your reports and profile details at any time. We do not sell data and there are no ads."],
  ["Is GST included?", "Yes, the prices for families include GST. Prices for organisations are shown before GST."],
];
const KINDS = [["plus", "Plus plan (waitlist)"], ["family", "Family Care plan (waitlist)"], ["clinic", "Clinic or hospital pilot"], ["organisation", "Employer, insurer or programme pilot"], ["other", "Something else"]];
const rupees = (n) => (n === 0 ? "₹0" : `₹${n.toLocaleString("en-IN")}`);

function RequestForm({ kind, setKind, formRef }) {
  const [f, setF] = useState({ name: "", organisation: "", email: "", phone: "", message: "", consent: false, website: "" });
  const [state, setState] = useState("idle"), [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const org = kind === "clinic" || kind === "organisation";
  const send = async (e) => {
    e.preventDefault(); setErr(""); setState("busy");
    try { await api("/leads", { method: "POST", body: { ...f, kind } }); setState("done"); } catch (e2) { setErr(e2.message === "Failed to fetch" ? "Could not reach the server. Please try again in a moment." : e2.message); setState("idle"); }
  };
  return (
    <section className="ld-sec ld-pg-sec" id="contact" ref={formRef}>
      <div className="ld-wrap pr-formwrap">
        <div>
          <h2 className="ld-h2 ld-pg-h2">{org ? "Request a pilot." : "Join the waitlist."}</h2>
          <p className="ld-lead">Tell us a little and we will get back to you. We only use these details to answer this request.</p>
          <ul className="pr-trust"><li><ShieldCheck size={18} />No payment is taken here</li><li><HeartHandshake size={18} />A person replies, not a bot</li></ul>
        </div>
        {state === "done" ? <div className="pr-thanks"><Check size={26} /><h3>Thank you, we have it.</h3><p>We will contact you soon. Meanwhile you can <Link href="/signup">try NuroCare free</Link>.</p></div> :
          <form className="pr-form" onSubmit={send}>
            <label>I am interested in<select value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <div className="pr-two"><label>Your name<input value={f.name} onChange={set("name")} required maxLength={80} autoComplete="name" /></label>
              {org && <label>Organisation<input value={f.organisation} onChange={set("organisation")} maxLength={120} autoComplete="organization" /></label>}</div>
            <div className="pr-two"><label>Email<input type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
              <label>Mobile number<input inputMode="numeric" maxLength={10} value={f.phone} onChange={set("phone")} autoComplete="tel-national" /></label></div>
            <p className="small muted" style={{ margin: "-.3rem 0 0" }}>Add at least one of email or mobile number.</p>
            <label>{org ? "What would you like to try?" : "Anything we should know? (optional)"}<textarea rows={3} maxLength={1000} value={f.message} onChange={set("message")} /></label>
            <input className="pr-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set("website")} name="website" />
            <label className="pr-check"><input type="checkbox" checked={f.consent} onChange={set("consent")} /> I agree that NuroCare may contact me about this request.</label>
            {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
            <button className="ld-btn" disabled={state === "busy"}>{state === "busy" ? "Sending…" : org ? "Request a pilot" : "Join the waitlist"}</button>
          </form>}
      </div>
    </section>);
}

export default function PricingPage() {
  const { user } = useAuth() || {};
  const [who, setWho] = useState("family");
  const [yearly, setYearly] = useState(true);
  const [kind, setKind] = useState("plus");
  const formRef = useRef(null);
  const ask = (k) => { setKind(k); setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const fam = who === "family";

  return (
    <PageShell active="/pricing">
      <section className="ld-pg-head">
        <div className="ld-wrap">
          <h1 className="ld-h1">Pricing that fits a family and a clinic.</h1>
          <p className="ld-lead">Free to start. Pay only when you want voice help, phone reminders and safety calls.</p>
          <div className="pr-notice" role="note"><Landmark size={18} /><span><b>Pilot period:</b> every feature is free while we build with our first users. The prices below are what plans will cost when billing opens.</span></div>
          <div className="pr-who" role="tablist" aria-label="Who is it for">
            <button role="tab" aria-selected={fam} className={fam ? "on" : ""} onClick={() => setWho("family")}>For families</button>
            <button role="tab" aria-selected={!fam} className={!fam ? "on" : ""} onClick={() => setWho("orgs")}>For clinics and organisations</button>
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          {fam ? <>
            <div className="pr-toggle" role="group" aria-label="Billing period">
              <button className={!yearly ? "on" : ""} aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
              <button className={yearly ? "on" : ""} aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly <em>Save about 16%</em></button>
            </div>
            <div className="pr-grid">
              {FAMILY.map((p, i) => { const price = yearly ? Math.round(p.y / 12) : p.m; return (
                <Reveal key={p.id} delay={i * 90} className={`pr-card ${p.pop ? "pop" : ""}`}>
                  {p.pop && <span className="pr-badge">Most popular</span>}
                  <h3>{p.name}</h3><p className="pr-blurb">{p.blurb}</p>
                  <div className="pr-price"><b>{rupees(price)}</b><span>{p.m === 0 ? "forever" : "a month"}</span></div>
                  <p className="pr-bill">{p.m === 0 ? "No card needed" : yearly ? `Billed ${rupees(p.y)} a year, GST included` : "Billed monthly, GST included"}</p>
                  {p.href ? <Link href={user ? "/dashboard" : p.href} className="pr-cta line">{user ? "Open dashboard" : p.cta}</Link> : <button className="pr-cta" onClick={() => ask(p.kind)}>{p.cta}</button>}
                  <ul>{p.items.map((x) => <li key={x}><Check size={16} />{x}</li>)}</ul>
                </Reveal>); })}
            </div>
            <p className="pr-fine">Plans include a fair amount of voice minutes and calls. Prices include GST. Emergency help is always free.</p>
          </> : <>
            <div className="pr-grid">
              {ORGS.map((p, i) => { const Icon = p.icon; return (
                <Reveal key={p.name} delay={i * 90} className={`pr-card ${p.pop ? "pop" : ""}`}>
                  {p.pop && <span className="pr-badge">Start here</span>}
                  <span className="pr-ic"><Icon size={22} /></span>
                  <h3>{p.name}</h3><p className="pr-blurb">{p.blurb}</p>
                  <div className="pr-price"><b>{p.price}</b></div><p className="pr-bill">{p.per}</p>
                  <p className="pr-note">{p.note}</p>
                  <button className="pr-cta" onClick={() => ask(p.kind)}>Request a pilot</button>
                  <ul>{p.items.map((x) => <li key={x}><Check size={16} />{x}</li>)}</ul>
                </Reveal>); })}
            </div>
            <p className="pr-fine">Prices for organisations are before GST. Pilot features are being built with our first partners, so we agree what you get in writing before you start.</p>
          </>}
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <Reveal><h2 className="ld-h2 ld-pg-h2 ld-center">Fair by design</h2></Reveal>
          <div className="pr-fair">
            {[["Rankings are never for sale", "Hospitals cannot pay to rank higher. Clinics pay for tools, never for position."], ["Emergency help is always free", "Emergency numbers, alerts and nearby 24x7 facilities cost nothing, for everyone."], ["Your data is not the product", "No ads, no selling data. Saved only with your consent, and you can delete it."]].map(([t, d], i) => (
              <Reveal key={t} delay={i * 80} className="pr-fairc"><ShieldCheck size={22} /><b>{t}</b><span>{d}</span></Reveal>))}
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap pr-faq">
          <Reveal><h2 className="ld-h2 ld-pg-h2">Questions</h2></Reveal>
          <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
      </section>

      <RequestForm kind={kind} setKind={setKind} formRef={formRef} />
    </PageShell>
  );
}
