export const metadata = { title: "Features — MedNavigator" };
const G = {
  "Assistant": ["Natural-language chat in English and Hindi", "Symptom → specialty guidance (no diagnosis)", "Emergency keyword detection with 108/112 prompts", "Optional LLM replies (Groq) with a rule-based fallback"],
  "Cost": ["Consultations, tests, procedures and treatments", "Itemised breakdown + likely extra expenses", "Tier, hospital type and room category aware", "Ranges with confidence level and data-source note", "Calibrated on submitted bills (learns as users add real bills)"],
  "Discovery & compare": ["Geolocation distance, specialty, type, emergency filters", "Hospitals, clinics and diagnostic centres", "Preference-weighted ranking with plain-language reasons", "Map link for each facility"],
  "Planning": ["Plans with budget and spend tracking", "Consultations, tests, follow-ups and expenses", "Upcoming reminders (with browser notifications)", "Consent-based health profile"],
  "Advanced": ["OCR in the browser (Tesseract) for uploaded reports", "Lab-value extraction and out-of-range flags", "Misleading-claim and overpricing checker", "Emergency facility finder", "Data export and account deletion"],
  "Platform": ["Email + Google sign-in, JWT sessions", "Neon Postgres database", "Admin portal for facilities and price baselines", "Rate limiting, helmet, validated inputs"],
};
export default function Features() {
  return (<>
    <h1>Features</h1>
    <div className="grid g2 mt">{Object.entries(G).map(([k, v]) => <div className="card" key={k}><h3>{k}</h3><ul>{v.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div>
  </>);
}
