"use client";
import { Heart, Languages, Lock, Stethoscope } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PageShell, CtaButtons } from "./Marketing";

const VALUES = [
  [Stethoscope, "Guidance, not diagnosis", "We tell you which kind of doctor to see and when to rush to an emergency. We never name a disease as the cause and never suggest medicines."],
  [Heart, "Cost you can plan around", "Treatment prices are hard to see before you go. We show a range with its source and the likely extras, so there are no surprises at the counter."],
  [Languages, "Your language, your voice", "Healthcare should not need good English or good typing. You can speak, listen and read in the language you are comfortable with."],
  [Lock, "Your data, your control", "Health data is stored only with your consent. You can export everything or delete your account at any time."],
];
const STEPS = [
  ["Tell us what is wrong", "Speak or type. The assistant maps symptoms to a specialty and flags emergencies instantly."],
  ["See what it may cost", "An itemised range for the treatment, by city tier and type of hospital."],
  ["Compare and choose", "Hospitals and clinics ranked on cost, distance, outcomes and news, with the reasons."],
  ["Plan and track", "Appointments, reminders, a budget and an expense calendar in one place."],
];
const BUILT = ["Gemini Live for the voice assistant", "Sarvam for reminder phone calls in Indian languages", "OpenStreetMap for nearby clinics", "Postgres on Neon for your data"];

export default function AboutPage() {
  const { user } = useAuth() || {};
  return (
    <PageShell active="/about">
      <section className="ld-pg-head">
        <div className="ld-wrap">
          <h1 className="ld-h1">About NuroCare.</h1>
          <p className="ld-lead">NuroCare is an AI healthcare navigator for patients in Tier 2 and Tier 3 India. We help you find the right specialist, see what care is likely to cost and keep track of it, before you walk in.</p>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap ld-pg-two">
          <div>
            <h2 className="ld-h2 ld-pg-h2">Why we exist</h2>
          </div>
          <div className="ld-pg-text">
            <p>Outside the big metros, choosing a doctor or a hospital is mostly guesswork. Prices are not shown, quality is hard to compare and most tools only speak English and expect you to type.</p>
            <p>We built NuroCare to change that. It answers in your language, by voice if you like, shows the money and the numbers behind each choice, and calls you when it is time for your medicine.</p>
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <h2 className="ld-h2 ld-pg-h2">What we believe</h2>
          <div className="ld-pg-grid ld-pg-grid-2">
            {VALUES.map(([Icon, t, d]) => (
              <article className="ld-pg-card" key={t}><span className="ld-pg-ic"><Icon size={22} /></span><h3>{t}</h3><p>{d}</p></article>
            ))}
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <h2 className="ld-h2 ld-pg-h2">How it works</h2>
          <ol className="ld-pg-steps">
            {STEPS.map(([t, d], i) => <li key={t}><b>{String(i + 1).padStart(2, "0")}</b><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap ld-pg-two">
          <div><h2 className="ld-h2 ld-pg-h2">What we are not</h2></div>
          <div className="ld-pg-text">
            <p>NuroCare is not a doctor and does not replace one. It does not diagnose, prescribe or give medicine doses. Cost figures are indicative, and prices, hospital statistics and news in this demo are sample data until real sources are connected. In an emergency, call <b>108</b> or <b>112</b>.</p>
            <h3 className="ld-pg-h3">Built with</h3>
            <ul className="ld-pg-list">{BUILT.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap ld-pg-cta">
          <h2 className="ld-h2">Try NuroCare.</h2>
          <p className="ld-lead">Free to start, in English or Hindi.</p>
          <CtaButtons user={user} />
        </div>
      </section>
    </PageShell>
  );
}
