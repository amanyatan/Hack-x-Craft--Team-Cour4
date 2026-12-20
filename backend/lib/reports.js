// Reference ranges are general adult values for demo purposes; labs' own ranges take precedence.
const TESTS = [
  { key: "Hemoglobin", re: /h(?:a)?emoglobin[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 12, hi: 17.5, unit: "g/dL", low: "May indicate anemia", high: "Above typical range" },
  { key: "Fasting glucose", re: /(?:fasting\s*(?:blood\s*)?(?:glucose|sugar)|FBS)[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 70, hi: 100, unit: "mg/dL", low: "Below typical range", high: "Above typical range (diabetes screening is advised)" },
  { key: "HbA1c", re: /hba1c[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 4, hi: 5.6, unit: "%", low: "Below typical range", high: "Above typical range (5.7-6.4 prediabetes range, 6.5+ diabetes range)" },
  { key: "Total cholesterol", re: /total\s*cholesterol[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 0, hi: 200, unit: "mg/dL", low: "", high: "Above desirable level" },
  { key: "LDL", re: /\bLDL[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 0, hi: 100, unit: "mg/dL", low: "", high: "Above optimal level" },
  { key: "Creatinine", re: /creatinine[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 0.6, hi: 1.3, unit: "mg/dL", low: "Below typical range", high: "Above typical range (kidney function review advised)" },
  { key: "WBC", re: /(?:wbc|white\s*blood\s*cells?)[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 4000, hi: 11000, unit: "/µL", low: "Below typical range", high: "Above typical range (may indicate infection)" },
  { key: "Platelets", re: /platelet[s]?(?:\s*count)?[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 150000, hi: 450000, unit: "/µL", low: "Below typical range", high: "Above typical range" },
  { key: "TSH", re: /\bTSH[^\d]{0,15}(\d+(?:\.\d+)?)/i, lo: 0.4, hi: 4.5, unit: "mIU/L", low: "Below typical range", high: "Above typical range" },
];

function summarize(text) {
  const findings = [];
  for (const t of TESTS) {
    const m = text.match(t.re);
    if (!m) continue;
    const v = parseFloat(m[1]);
    const status = v < t.lo ? "low" : v > t.hi ? "high" : "normal";
    findings.push({ test: t.key, value: v, unit: t.unit, range: `${t.lo}-${t.hi}`, status, note: status === "low" ? t.low : status === "high" ? t.high : "Within typical range" });
  }
  const abn = findings.filter((f) => f.status !== "normal");
  const text_summary = !findings.length
    ? "No known lab values were recognised. Try a clearer scan or paste the text."
    : abn.length
      ? `${findings.length} values found; ${abn.length} outside typical range: ${abn.map((f) => `${f.test} (${f.value} ${f.unit}, ${f.status})`).join(", ")}. Please discuss these with a doctor.`
      : `${findings.length} values found, all within typical ranges.`;
  return { findings, summary: text_summary, disclaimer: "Automated summary of text, not a diagnosis. Reference ranges are generic; follow your lab's ranges and your doctor's advice." };
}

module.exports = { summarize };
