"use client";
import Link from "next/link";
import { BarChart3, Check, FileText, IndianRupee, Mic, Minus, PhoneCall, Scale, ShieldAlert, Wallet, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PageShell, Reveal, CtaBlock, NodeMap } from "./Marketing";

const FEATURES = [
  [Mic, "Voice-to-voice assistant", "Talk, do not type. Asha listens and answers out loud in Hindi, English and other Indian languages, in about a second. She finds nearby doctors and clinics, tells you the closest ones and opens the booking screen."],
  [PhoneCall, "Medicine reminder calls", "Set your times once. Asha phones you in your own language, up to four times a day, and tells you it is time to take your medicine. No app to open, no notification to miss."],
  [BarChart3, "Clinics and data, broken down", "An exact breakdown for every clinic and hospital: itemised cost, success and complication rates, cases handled, beds free, doctors' fees and recent news, side by side and ranked with the reasons."],
  [IndianRupee, "Honest cost ranges", "Every estimate is a range with a confidence level, its source and the likely extra costs. Government, private and corporate hospitals are shown together so you can plan the money."],
  [FileText, "Reports explained in your language", "Upload a lab report and get a plain summary in 10 Indian languages, what needs attention, a comparison with your older report with graphs, and a voice walkthrough."],
  [ShieldAlert, "Safety check-in calls", "Tell NuroCare when to call you, every 12 or 24 hours. If you do not pick up after three tries, it phones the person you trust, so someone checks on you. Your language, your contact."],
  [Scale, "Hospital comparison that explains itself", "Pick a treatment and see hospitals ranked by cost, results, distance and experience, side by side, with the reasons in plain words."],
  [Wallet, "Your health money in one place", "An expense calendar with a monthly budget, a lab-test budget that compares local clinics, and your appointments, all in one workspace you can export."],
];

// kind: "only" = others do not have it, "part" = others have a weaker version, "both" = common to all
const ROWS = [
  ["Voice assistant", "Voice-to-voice agent in Indian languages", "Text chat only, or none", "only"],
  ["Medicine reminders", "Automatic phone calls in your language", "App notifications you can miss", "only"],
  ["Safety check-ins", "Calls you, then your emergency contact if you miss three", "Not offered", "only"],
  ["Cost", "Itemised range with source and confidence", "One price, or no price", "only"],
  ["Clinic data", "Exact breakdown: outcomes, beds, fees, news", "A basic listing: name, rating, address", "part"],
  ["Hospital comparison", "Ranked side by side, with the reasons", "A list, with no ranking or reasons", "part"],
  ["Reports", "Explained and compared with your last one", "Not offered, or English only", "only"],
  ["Emergency help", "Emergency words flagged, 108 / 112 shown at once", "Emergency numbers listed", "both"],
  ["Your data", "Saved only with your consent, you can delete it", "Privacy settings and account controls", "both"],
];

const NODES = [
  [Mic, "Voice agent", "Talks in your language", 100, 55, "l"], [PhoneCall, "Reminder calls", "Calls you for medicines", 100, 165, "l"], [ShieldAlert, "Check-in calls", "Then your contact", 100, 275, "l"], [BarChart3, "Clinic data", "Exact breakdowns", 100, 385, "l"],
  [IndianRupee, "Cost ranges", "Itemised, with sources", 900, 55, "r"], [Scale, "Compare hospitals", "Ranked, with reasons", 900, 165, "r"], [FileText, "Reports", "Explained simply", 900, 275, "r"], [Wallet, "Expenses", "Budget and calendar", 900, 385, "r"],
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
          <NodeMap nodes={NODES} label="NuroCare connects voice, reminders, clinic data, costs, reports and expenses" />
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
            {ROWS.map(([k, a, b, kind], i) => (
              <Reveal className="ld-cmp-row" role="row" key={k} delay={Math.min(i, 5) * 60}>
                <span role="cell" className="ld-cmp-k">{k}</span>
                <span role="cell" className="ld-cmp-us"><Check size={18} aria-label="Yes" />{a}</span>
                <span role="cell" className={`ld-cmp-oth ${kind}`}>{kind === "both" ? <Check size={18} aria-label="Yes" /> : kind === "part" ? <Minus size={18} aria-label="Partly" /> : <X size={18} aria-label="No" />}{b}</span>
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
