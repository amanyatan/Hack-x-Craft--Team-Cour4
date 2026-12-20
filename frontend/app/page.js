import Link from "next/link";

const F = [
  ["🤖", "AI assistant (English + हिन्दी)", "Describe symptoms and get the right specialty to see, plus automatic emergency alerts. Never a diagnosis."],
  ["💰", "Cost estimator", "Itemised ranges by city tier, hospital type and room, with a confidence level and sources."],
  ["📍", "Hospital discovery", "Nearby hospitals, clinics and diagnostic centres filtered by specialty, distance and price."],
  ["⚖️", "Compare & decide", "Side-by-side comparison with a ranking that explains why a hospital is recommended."],
  ["🗓️", "Healthcare plans", "Budgets, planned visits and tests, expense tracking and appointment reminders."],
  ["📄", "Report summaries + OCR", "Upload a lab report; text is extracted in your browser and key values are flagged."],
];

export default function Home() {
  return (<>
    <section className="hero">
      <h1>Know the right doctor — and the likely cost — before you step into a hospital</h1>
      <p>Built for patients in Tier 2 and Tier 3 India, where price and choice are hardest to see. Transparent, indicative and privacy-first.</p>
      <Link className="btn" href="/signup">Get started free</Link><Link className="btn ghost" href="/features">See features</Link>
    </section>
    <section className="grid g3">
      {F.map(([i, t, d]) => <div className="card" key={t}><div style={{ fontSize: "1.8rem" }}>{i}</div><h3>{t}</h3><p className="muted">{d}</p></div>)}
    </section>
    <section className="card mt center">
      <h2>Responsible by design</h2>
      <p className="muted">Estimates are labelled indicative with their data source · no diagnoses · health data stored only with your consent · export or delete it any time.</p>
    </section>
  </>);
}
