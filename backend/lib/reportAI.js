// Medical report reader: Gemini vision/text extracts the lab values, then writes a plain-language summary in the user's language.
// Not a diagnosis tool: every summary carries a disclaimer, medicines are only repeated if the report itself lists them.
const { GoogleGenAI, Type } = require("@google/genai");
const { summarize: regexSummarize } = require("./reports");

const LANGS = { en: "English", hi: "Hindi (Devanagari script)", gu: "Gujarati", pa: "Punjabi (Gurmukhi script)", ml: "Malayalam", mr: "Marathi", bn: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada" };
// tried in order: busy (503), unavailable (404) or rate-limited (429) models fall through to the next one
const MODELS = [process.env.REPORT_MODEL, "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"].filter(Boolean);
const DISCLAIMER = "This is an automated explanation of your report, not a diagnosis. Reference ranges vary by lab and person. Please show the report to a doctor before making any decision about treatment or medicines.";
let ai;
const client = () => (ai ||= process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } }) : null);

const S = { type: Type.STRING }, N = { type: Type.NUMBER, nullable: true };
const arr = (items) => ({ type: Type.ARRAY, items });
const obj = (properties) => ({ type: Type.OBJECT, properties });

const EXTRACT_SCHEMA = obj({
  meta: obj({ report_type: S, lab: S, patient_name: S, age: S, sex: S, report_date: S, doctor: S }),
  tests: arr(obj({ key: S, name: S, value: N, unit: S, ref_low: N, ref_high: N, status: S })),
  medicines_listed: arr(S),
});
const NARRATE_SHAPE = ` Reply with ONE JSON object with exactly these keys: headline (string), overview (string), issues (array of {title, explanation, severity}), normal_findings (array of strings), what_it_may_suggest (string), lifestyle (array of strings), questions_for_doctor (array of strings), see_doctor_soon (string), medicines_note (string). At most 5 issues and 4 items in each other list; every field one or two short sentences. severity is mild, moderate or important.`;

async function gen({ parts, system, schema }) {
  const c = client(); if (!c) throw Object.assign(new Error("AI is not configured on the server"), { code: "AI_UNAVAILABLE" });
  let last;
  for (let round = 0; round < 3; round++) { // preview models return 503 "high demand" in bursts: sweep the list a few times with a short pause
    if (round) await new Promise((r) => setTimeout(r, 1500 * round));
    let transient = false;
    for (const model of MODELS) {
      try {
        const r = await c.models.generateContent({ model, contents: [{ role: "user", parts }],
          config: { systemInstruction: system, responseMimeType: "application/json", ...(schema ? { responseSchema: schema } : {}), temperature: 0.2, httpOptions: { timeout: 25000 } } });
        return JSON.parse(r.text);
      } catch (e) {
        last = e; console.error(`report AI (${model}) failed:`, String(e.message).slice(0, 110));
        if (/\b(503|404|429|504|UNAVAILABLE|DEADLINE|quota|exhausted|overloaded)\b/i.test(e.message) || e instanceof SyntaxError) transient = true;
        else return Promise.reject(Object.assign(new Error("Could not read the report with AI"), { code: "AI_UNAVAILABLE" })); // bad request: another model will not help
      }
    }
    if (!transient) break;
  }
  throw Object.assign(new Error(/quota|429/i.test(last?.message) ? "AI quota exceeded, try again in a minute" : "The AI is busy right now. Please try again in a moment."), { code: "AI_UNAVAILABLE" });
}

const statusOf = (t) => {
  if (t.value == null) return "unknown";
  if (t.ref_low != null && t.value < t.ref_low) return "low";
  if (t.ref_high != null && t.value > t.ref_high) return "high";
  return t.ref_low != null || t.ref_high != null ? "normal" : (["low", "high", "normal", "critical"].includes(t.status) ? t.status : "unknown");
};
const cleanKey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 %/]+/g, " ").replace(/\s+/g, " ").trim();

// image: { data: base64, mimeType } | null ; text: string
async function extract({ image, text }) {
  const parts = [];
  if (image) parts.push({ inlineData: { data: image.data, mimeType: image.mimeType } });
  parts.push({ text: `${text ? `Report text:\n${text.slice(0, 20000)}\n\n` : ""}Read this medical/lab report. List EVERY measured test with its numeric value, unit and the reference range printed on the report (null if not printed). "key" = lowercase canonical English name (e.g. "hemoglobin", "fasting glucose", "total cholesterol", "creatinine", "tsh"). "status" = low | high | normal | critical based on the printed range (or a typical adult range if none). Put any medicines/prescriptions written in the report in medicines_listed. report_date must be YYYY-MM-DD or empty; Indian reports write dates as DD/MM/YYYY (02/10/2026 is 2 October 2026). If this is not a medical report, return empty tests. Do not invent values.` });
  const d = await gen({ parts, schema: EXTRACT_SCHEMA, system: "You are a careful medical report data extractor. Output only what is printed in the report." });
  d.tests = (d.tests || []).filter((t) => t.name && t.value != null && isFinite(t.value)).slice(0, 80).map((t) => ({ ...t, key: cleanKey(t.key || t.name), status: statusOf(t) }));
  d.meta ||= {}; d.medicines_listed ||= [];
  return d;
}

async function narrate({ meta, tests, medicines_listed }, lang = "en") {
  const L = LANGS[lang] || LANGS.en;
  const abn = tests.filter((t) => t.status !== "normal");
  const system = `You explain medical lab reports to ordinary people in India. Write ONLY in ${L}${lang === "en" ? "" : " (simple everyday words; keep test names in English in brackets)"}. Be calm, clear and kind. Rules: never state a definite diagnosis (say "may suggest" / "can be linked to"); never prescribe or suggest any medicine or dose; if the report lists medicines, only mention them in medicines_note and say to take them as the doctor prescribed; give practical diet/lifestyle tips and questions for the doctor; severity is one of mild | moderate | important; always recommend a doctor review. Keep each field short.`;
  const data = { patient: { age: meta.age, sex: meta.sex }, report_type: meta.report_type, abnormal: abn.map(({ name, value, unit, ref_low, ref_high, status }) => ({ name, value, unit, ref_low, ref_high, status })), normal_count: tests.length - abn.length, normal_names: tests.filter((t) => t.status === "normal").map((t) => t.name), medicines_in_report: medicines_listed };
  // no responseSchema here: schema-enforced decoding of long Indic text was slow and flaky, a described JSON shape is fast and reliable
  const n = await gen({ parts: [{ text: `Explain this report.\n${JSON.stringify(data)}` }], schema: null, system: system + NARRATE_SHAPE });
  const list = (v) => (Array.isArray(v) ? v.map(String) : []);
  return { headline: String(n.headline || ""), overview: String(n.overview || ""), issues: (Array.isArray(n.issues) ? n.issues : []).slice(0, 6).map((i) => ({ title: String(i.title || ""), explanation: String(i.explanation || ""), severity: ["mild", "moderate", "important"].includes(i.severity) ? i.severity : "moderate" })),
    normal_findings: list(n.normal_findings), what_it_may_suggest: String(n.what_it_may_suggest || ""), lifestyle: list(n.lifestyle), questions_for_doctor: list(n.questions_for_doctor), see_doctor_soon: String(n.see_doctor_soon || ""), medicines_note: String(n.medicines_note || "") };
}

// distance outside the reference range, as a fraction of the range width (0 = inside)
const dist = (v, lo, hi) => { const w = (hi ?? lo) - (lo ?? hi) || Math.abs(hi ?? lo ?? 1) * 0.2 || 1; return lo != null && v < lo ? (lo - v) / w : hi != null && v > hi ? (v - hi) / w : 0; };

function diff(cur, prev) {
  const pm = new Map(prev.tests.map((t) => [t.key, t])), rows = [];
  for (const c of cur.tests) {
    const p = pm.get(c.key); if (!p) continue;
    const lo = c.ref_low ?? p.ref_low, hi = c.ref_high ?? p.ref_high;
    const dc = dist(c.value, lo, hi), dp = dist(p.value, lo, hi), change = c.value - p.value, pct = p.value ? (change / p.value) * 100 : null;
    const verdict = lo == null && hi == null ? "changed" : dc < dp - 0.05 ? "improved" : dc > dp + 0.05 ? "worsened" : (Math.abs(pct ?? 0) < 3 ? "stable" : dc === 0 && dp === 0 ? "stable" : dc < dp ? "improved" : "stable");
    rows.push({ key: c.key, name: c.name, unit: c.unit, current: c.value, previous: p.value, change: +change.toFixed(2), pct: pct == null ? null : +pct.toFixed(1), ref_low: lo ?? null, ref_high: hi ?? null, status_now: c.status, status_before: p.status, verdict });
  }
  const only = (a, b) => a.tests.filter((t) => !b.tests.some((x) => x.key === t.key)).map((t) => t.name);
  const n = (v) => rows.filter((r) => r.verdict === v).length;
  const overall = !rows.length ? "no_common_tests" : n("improved") > n("worsened") ? (n("worsened") ? "mixed" : "better") : n("worsened") > n("improved") ? (n("improved") ? "mixed" : "worse") : n("improved") ? "mixed" : "same";
  return { rows, overall, counts: { improved: n("improved"), worsened: n("worsened"), stable: n("stable"), changed: n("changed") }, only_now: only(cur, prev), only_before: only(prev, cur) };
}

const COMPARE_SHAPE = " Reply with ONE JSON object with keys: headline (string), improvements (array of strings), concerns (array of strings), unchanged (array of strings), advice (array of strings). At most 5 items per list.";
async function narrateCompare(d, lang, dates) {
  const system = `You compare two medical lab reports for an ordinary person in India. Write ONLY in ${LANGS[lang] || LANGS.en}${lang === "en" ? "" : " (simple everyday words; test names in English in brackets)"}. Be encouraging but honest. Never diagnose, never suggest medicines or doses, recommend discussing changes with a doctor. Keep each item to one short sentence.`;
  const c = await gen({ parts: [{ text: `Earlier report ${dates.before || "(date unknown)"} vs newer report ${dates.now || "(date unknown)"}. Overall: ${d.overall}.\n${JSON.stringify(d.rows.map(({ name, previous, current, unit, pct, verdict, ref_low, ref_high }) => ({ name, previous, current, unit, pct, verdict, ref_low, ref_high })))}` }], schema: null, system: system + COMPARE_SHAPE });
  const list = (v) => (Array.isArray(v) ? v.map(String) : []);
  return { headline: String(c.headline || ""), improvements: list(c.improvements), concerns: list(c.concerns), unchanged: list(c.unchanged), advice: list(c.advice) };
}

// No AI available: regex fallback so the page still works in English
function fallback(text) {
  const s = regexSummarize(text);
  const tests = s.findings.map((f) => { const [lo, hi] = f.range.split("-").map(Number); return { key: cleanKey(f.test), name: f.test, value: f.value, unit: f.unit, ref_low: lo, ref_high: hi, status: f.status }; });
  const abn = tests.filter((t) => t.status !== "normal");
  return { meta: {}, tests, medicines_listed: [], summary: { headline: s.summary, overview: s.summary, issues: abn.map((t) => ({ title: `${t.name}: ${t.value} ${t.unit} (${t.status})`, explanation: "Outside the typical range. Please discuss with a doctor.", severity: "moderate" })), normal_findings: tests.filter((t) => t.status === "normal").map((t) => t.name), what_it_may_suggest: "", lifestyle: [], questions_for_doctor: [], see_doctor_soon: "", medicines_note: "" } };
}

module.exports = { LANGS, DISCLAIMER, extract, narrate, diff, narrateCompare, fallback, statusOf, cleanKey };
