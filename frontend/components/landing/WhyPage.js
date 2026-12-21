"use client";
import Link from "next/link";
import { BarChart3, Check, FileText, IndianRupee, Mic, Minus, PhoneCall, Wallet } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PageShell, CtaButtons } from "./Marketing";

const FEATURES = [
  [Mic, "Voice-to-voice assistant", "Talk, do not type. Asha listens and answers out loud in Hindi, English and other Indian languages, in about a second. She finds nearby doctors and clinics, tells you the closest ones and opens the booking screen."],
  [PhoneCall, "Medicine reminder calls", "Set your times once. Asha phones you in your own language, up to four times a day, and tells you it is time to take your medicine. No app to open, no notification to miss."],
  [BarChart3, "Clinics and data, broken down", "An exact breakdown for every clinic and hospital: itemised cost, success and complication rates, cases handled, beds free, doctors' fees and recent news, side by side and ranked with the reasons."],
  [IndianRupee, "Honest cost ranges", "Every estimate is a range with a confidence level, its source and the likely extra costs. Government, private and corporate hospitals are shown together so you can plan the money."],
  [FileText, "Reports explained in your language", "Upload a lab report and get a plain summary in 10 Indian languages, what needs attention, a comparison with your older report with graphs, and a voice walkthrough."],
  [Wallet, "Your health money in one place", "An expense calendar with a monthly budget, a lab-test budget that compares local clinics, and your appointments, all in one workspace you can export."],
];

const ROWS = [
  ["Voice-to-voice assistant in Indian languages", "Mostly text chat, or none"],
  ["Phone-call medicine reminders in your language", "App notifications only"],
  ["Itemised cost with a confidence level and source", "One price, or no price"],
  ["Hospital outcomes, beds and news side by side", "Name, rating and address"],
  ["Lab report explained, compared with your last one", "Not offered, or English only"],
  ["Expense calendar, budgets and test-price comparison", "Not offered"],
  ["Emergency words detected, 108 / 112 shown at once", "Not offered"],
  ["Consent-based data, export or delete any time", "Varies"],
];

export default function WhyPage() {
  const { user } = useAuth() || {};
  return (
    <PageShell active="/why-we-are-better">
      <section className="ld-pg-head">
        <div className="ld-wrap">
          <h1 className="ld-h1">Why NuroCare is better.</h1>
          <p className="ld-lead">Most health apps hand you a list of hospitals. NuroCare talks to you in your language, calls you when it matters, and shows the cost and the numbers behind every choice.</p>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <div className="ld-pg-grid">
            {FEATURES.map(([Icon, t, d]) => (
              <article className="ld-pg-card" key={t}>
                <span className="ld-pg-ic"><Icon size={22} /></span>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <h2 className="ld-h2 ld-pg-h2">NuroCare compared with the others</h2>
          <p className="ld-lead ld-pg-sub">Others means typical symptom-checker and hospital-listing apps, not one named product.</p>
          <div className="ld-cmp" role="table" aria-label="NuroCare compared with typical alternatives">
            <div className="ld-cmp-row ld-cmp-head" role="row"><span role="columnheader">What you get</span><span role="columnheader" className="ld-cmp-us">NuroCare</span><span role="columnheader">Others</span></div>
            {ROWS.map(([a, b]) => (
              <div className="ld-cmp-row" role="row" key={a}>
                <span role="cell">{a}</span>
                <span role="cell" className="ld-cmp-us"><Check size={18} aria-label="Yes" /></span>
                <span role="cell" className="ld-cmp-no"><Minus size={14} aria-hidden="true" />{b}</span>
              </div>
            ))}
          </div>
          <p className="ld-pg-note">NuroCare gives guidance, not a diagnosis. Prices, hospital statistics and news shown in this demo are sample data until real sources are connected.</p>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap ld-pg-cta">
          <h2 className="ld-h2">See the difference yourself.</h2>
          <p className="ld-lead">Free to start. Talk to Asha, compare two hospitals and upload a report in a few minutes.</p>
          <CtaButtons user={user} />
        </div>
      </section>
    </PageShell>
  );
}
