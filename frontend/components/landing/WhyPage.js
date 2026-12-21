"use client";
import Link from "next/link";
import { BarChart3, Check, FileText, IndianRupee, Mic, PhoneCall, Wallet, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PageShell, Reveal, CtaBlock } from "./Marketing";

const FEATURES = [
  [Mic, "Voice-to-voice assistant", "Talk, do not type. Asha listens and answers out loud in Hindi, English and other Indian languages, in about a second. She finds nearby doctors and clinics, tells you the closest ones and opens the booking screen."],
  [PhoneCall, "Medicine reminder calls", "Set your times once. Asha phones you in your own language, up to four times a day, and tells you it is time to take your medicine. No app to open, no notification to miss."],
  [BarChart3, "Clinics and data, broken down", "An exact breakdown for every clinic and hospital: itemised cost, success and complication rates, cases handled, beds free, doctors' fees and recent news, side by side and ranked with the reasons."],
  [IndianRupee, "Honest cost ranges", "Every estimate is a range with a confidence level, its source and the likely extra costs. Government, private and corporate hospitals are shown together so you can plan the money."],
  [FileText, "Reports explained in your language", "Upload a lab report and get a plain summary in 10 Indian languages, what needs attention, a comparison with your older report with graphs, and a voice walkthrough."],
  [Wallet, "Your health money in one place", "An expense calendar with a monthly budget, a lab-test budget that compares local clinics, and your appointments, all in one workspace you can export."],
];

const ROWS = [
  ["Voice assistant", "Voice-to-voice agent in Indian languages", "Text chat only, or none"],
  ["Reminders", "Automatic phone calls in your language", "App notifications you can miss"],
  ["Cost", "Itemised range with source and confidence", "One price, or no price"],
  ["Clinic data", "Exact breakdown: outcomes, beds, fees, news", "Name, rating and address"],
  ["Reports", "Explained and compared with your last one", "Not offered, or English only"],
  ["Money", "Expense calendar, budgets, test-price comparison", "Not offered"],
  ["Safety", "Emergency words flagged, 108 / 112 at once", "Not offered"],
  ["Your data", "Consent-based, export or delete any time", "Varies"],
];

// nodes around the hub; the beam on each path travels toward or away from the centre
const NODES = [
  [Mic, "Voice agent", 100, 70, "l"], [PhoneCall, "Reminder calls", 100, 220, "l"], [BarChart3, "Clinic data", 100, 370, "l"],
  [IndianRupee, "Cost ranges", 900, 70, "r"], [FileText, "Reports", 900, 220, "r"], [Wallet, "Expenses", 900, 370, "r"],
];
const path = (x, y, side) => (side === "l" ? `M${x} ${y} C 300 ${y}, 300 220, 500 220` : `M500 220 C 700 220, 700 ${y}, ${x} ${y}`);

function NodeMap() {
  return (
    <Reveal className="ld-nodes" aria-label="NuroCare connects voice, reminders, clinic data, costs, reports and expenses">
      <svg viewBox="0 0 1000 440" preserveAspectRatio="none" aria-hidden="true">
        {NODES.map(([, , x, y, s], i) => (
          <g key={i}>
            <path d={path(x, y, s)} className="ld-nd-line" pathLength="100" />
            <path d={path(x, y, s)} className="ld-nd-beam" pathLength="100" style={{ animationDelay: `${i * 0.55}s` }} />
          </g>
        ))}
      </svg>
      <span className="ld-nd ld-nd-hub" style={{ left: "50%", top: "50%" }}><img src="/logo.svg" alt="" width={44} height={44} /><b>NuroCare</b></span>
      {NODES.map(([Icon, label, x, y], i) => (
        <span className="ld-nd" key={label} style={{ left: `${x / 10}%`, top: `${(y / 440) * 100}%`, animationDelay: `${i * 0.3}s` }}><Icon size={22} /><b>{label}</b></span>
      ))}
    </Reveal>
  );
}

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
          <NodeMap />
          <div className="ld-pg-grid">
            {FEATURES.map(([Icon, t, d], i) => (
              <Reveal as="article" delay={(i % 3) * 90} className="ld-pg-card" key={t}>
                <span className="ld-pg-ic"><Icon size={22} /></span>
                <h3>{t}</h3>
                <p>{d}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <Reveal><h2 className="ld-h2 ld-pg-h2 ld-center">NuroCare compared with the others</h2></Reveal>
          <div className="ld-cmp" role="table" aria-label="NuroCare compared with typical alternatives">
            <Reveal className="ld-cmp-row ld-cmp-head" role="row"><span role="columnheader">What you get</span><span role="columnheader" className="ld-cmp-us">NuroCare</span><span role="columnheader">Others</span></Reveal>
            {ROWS.map(([k, a, b], i) => (
              <Reveal className="ld-cmp-row" role="row" key={k} delay={Math.min(i, 5) * 60}>
                <span role="cell" className="ld-cmp-k">{k}</span>
                <span role="cell" className="ld-cmp-us"><Check size={18} aria-label="Yes" />{a}</span>
                <span role="cell" className="ld-cmp-no"><X size={18} aria-label="No" />{b}</span>
              </Reveal>
            ))}
          </div>
          <p className="ld-pg-note">NuroCare gives guidance, not a diagnosis. Prices, hospital statistics and news shown in this demo are sample data until real sources are connected.</p>
        </div>
      </section>

      <section className="ld-sec ld-pg-sec">
        <div className="ld-wrap">
          <CtaBlock user={user} title="See the difference yourself." text="Talk to Asha, compare two hospitals and upload a report in a few minutes." />
        </div>
      </section>
    </PageShell>
  );
}
