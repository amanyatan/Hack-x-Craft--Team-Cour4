import Link from "next/link";

export const metadata = { title: "Product — MedNavigator" };
const STEPS = [
  ["1. Tell us what is wrong", "Chat in English or Hindi. The assistant maps symptoms to a specialty and flags emergencies instantly."],
  ["2. See what it may cost", "Pick a treatment, city tier and hospital type. Get an itemised range with confidence and sources, plus likely extra costs."],
  ["3. Compare providers", "Rank hospitals by cost, distance, rating and facilities — weights are yours — and read why each is recommended."],
  ["4. Plan and track", "Turn a choice into a plan with budget, visits, tests, expenses and reminders."],
];
export default function Product() {
  return (<>
    <h1>How it works</h1>
    <p className="muted">One workflow from the first symptom to a budgeted plan, for patients and for hospital admins who keep the data fresh.</p>
    <div className="grid g2 mt">{STEPS.map(([t, d]) => <div className="card" key={t}><h3>{t}</h3><p className="muted">{d}</p></div>)}</div>
    <div className="grid g2 mt">
      <div className="card"><h3>For patients</h3><p className="muted">Discovery, cost estimates, comparison, plans, reminders, report summaries, claim checker and a consent-based health profile.</p></div>
      <div className="card"><h3>For administrators</h3><p className="muted">A separate admin portal to add and verify facilities, update treatment baselines and watch platform statistics.</p></div>
    </div>
    <div className="center mt"><Link className="btn" href="/signup">Create an account</Link></div>
  </>);
}
