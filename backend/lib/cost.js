const { q } = require("../db");

const TIER = { 1: 1, 2: 0.75, 3: 0.6 };
const TYPE = { government: 0.15, private: 0.7, corporate: 1.1 };
const ROOM = { general: 0.85, semi: 1, private: 1.3, icu: 1.8 };
const ROOM_SHARE_KEY = "Room & Nursing";

// Learned correction: mean ln(actual / formula) from reported bills for the same tier+type (shrunk toward 0 for small n).
// Small TTL cache: a comparison estimates dozens of hospitals and each used to cost 3 remote DB round trips.
const cache = new Map();
const cached = (key, fn) => { const hit = cache.get(key); if (hit && hit.exp > Date.now()) return hit.p; const p = fn(); cache.set(key, { p, exp: Date.now() + 30000 }); p.catch(() => cache.delete(key)); return p; };
const clearCostCache = () => cache.clear();
const calibration = (tier, type) => cached(`cal|${tier}|${type}`, () => calibrationQ(tier, type));
async function calibrationQ(tier, type) {
  const rows = await q(
    `SELECT b.amount, t.base_cost FROM bill_reports b JOIN treatments t ON t.id=b.treatment_id WHERE b.tier=$1 AND b.hospital_type=$2`,
    [tier, type]);
  if (!rows.length) return { factor: 1, n: 0, real: 0 };
  const m = rows.reduce((s, r) => s + Math.log(r.amount / (r.base_cost * TIER[tier] * TYPE[type])), 0) / rows.length;
  const w = rows.length / (rows.length + 10);
  const real = (await q(`SELECT count(*)::int n FROM bill_reports WHERE tier=$1 AND hospital_type=$2 AND NOT synthetic`, [tier, type]))[0].n;
  return { factor: Math.exp(m * w), n: rows.length, real };
}

async function estimate({ treatmentId, tier = 2, type = "private", room = "semi", hospital }) {
  const [t] = await cached(`t|${treatmentId}`, () => q("SELECT * FROM treatments WHERE id=$1", [treatmentId]));
  if (!t) return null;
  tier = hospital ? hospital.tier : +tier;
  type = hospital ? hospital.type : type;
  if (!TIER[tier] || !TYPE[type] || !ROOM[room]) throw new Error("Invalid tier, type or room");
  const cal = await calibration(tier, type);
  const base = t.base_cost * TIER[tier] * TYPE[type] * cal.factor;
  const roomAdj = t.stay_days > 0 ? ROOM[room] : 1;
  const mid = base * roomAdj;
  const items = Object.entries(t.components).map(([name, share]) => {
    const adj = name === ROOM_SHARE_KEY ? ROOM[room] / roomAdj : 1; // room multiplier applies to the room line only
    const amt = base * share * (name === ROOM_SHARE_KEY ? ROOM[room] : 1);
    return { item: name, amount: Math.round(amt / 100) * 100, adj };
  });
  const total = items.reduce((s, i) => s + i.amount, 0);
  const spread = cal.real >= 10 ? 0.15 : cal.n >= 10 ? 0.25 : 0.35;
  const extras = [];
  if (t.category !== "consultation" && t.category !== "diagnostic") {
    extras.push({ item: "Possible extra diagnostics", low: Math.round(total * 0.03), high: Math.round(total * 0.1) });
    extras.push({ item: "Discharge medicines", low: Math.round(total * 0.02), high: Math.round(total * 0.06) });
    extras.push({ item: "Follow-up consultations", low: Math.round(total * 0.02), high: Math.round(total * 0.05) });
  }
  const confidence = cal.real >= 10 ? "high" : cal.n >= 10 ? "medium" : "low";
  return {
    treatment: { id: t.id, name: t.name, specialty: t.specialty, category: t.category, stay_days: t.stay_days },
    inputs: { tier, type, room },
    range: { low: Math.round((total * (1 - spread)) / 100) * 100, mid: Math.round(total / 100) * 100, high: Math.round((total * (1 + spread)) / 100) * 100 },
    breakdown: items.map(({ item, amount }) => ({ item, amount })),
    possible_extras: extras,
    confidence: { level: confidence, reason: `Baseline price × tier × hospital type, calibrated on ${cal.n} bill reports (${cal.real} real, ${cal.n - cal.real} synthetic).` },
    sources: [`Treatment baseline: ${t.source}`, "Bill reports table (user submitted + synthetic demo)"],
    disclaimer: "Indicative estimate only. Actual cost depends on the doctor, case complexity and hospital. Not medical advice.",
  };
}

module.exports = { estimate, clearCostCache, TIER, TYPE, ROOM };
