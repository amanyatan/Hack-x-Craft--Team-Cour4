require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const { pool, migrate, q } = require("./db");
const { estimate, clearCostCache } = require("./lib/cost");
const { respond, isEmergency } = require("./lib/assistant");
const { summarize } = require("./lib/reports");

const SECRET = process.env.JWT_SECRET;
if (!SECRET) { console.error("JWT_SECRET missing in backend/.env"); process.exit(1); }
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const ADMINS = (process.env.ADMIN_EMAILS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);

const app = express();
// behind Render's proxy: trust the first hop so rate limits count each visitor by their own IP, not the proxy's
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: (process.env.FRONTEND_URL || "http://localhost:3000").split(",") }));
// the report upload route takes a photo/PDF as base64, so it gets its own larger body limit
app.use((req, res, next) => (req.path === "/api/reports/analyze" ? next() : express.json({ limit: "1mb" })(req, res, next)));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 120 }));
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// ---------- auth ----------
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: "7d" });
const pub = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });
const auth = (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET); next(); }
  catch { bad(res, "Login required", 401); }
};
const admin = (req, res, next) => (req.user.role === "admin" ? next() : bad(res, "Admin only", 403));

app.post("/api/auth/register", rateLimit({ windowMs: 60_000, limit: 10 }), wrap(async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!/^\S+@\S+\.\S+$/.test(email || "") || (password || "").length < 8 || !(name || "").trim()) return bad(res, "Valid name, email and a password of 8+ characters are required");
  if ((await q("SELECT 1 FROM users WHERE email=$1", [email.toLowerCase()])).length) return bad(res, "Email already registered", 409);
  const role = ADMINS.includes(email.toLowerCase()) ? "admin" : "patient";
  const [u] = await q("INSERT INTO users(email,name,password_hash,role) VALUES($1,$2,$3,$4) RETURNING *", [email.toLowerCase(), name.trim(), await bcrypt.hash(password, 10), role]);
  res.json({ token: sign(u), user: pub(u) });
}));

app.post("/api/auth/login", rateLimit({ windowMs: 60_000, limit: 20 }), wrap(async (req, res) => {
  const { email, password } = req.body || {};
  const [u] = await q("SELECT * FROM users WHERE email=$1", [(email || "").toLowerCase()]);
  if (!u || !u.password_hash || !(await bcrypt.compare(password || "", u.password_hash))) return bad(res, "Wrong email or password", 401);
  res.json({ token: sign(u), user: pub(u) });
}));

app.post("/api/auth/google", wrap(async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return bad(res, "Google login is not configured on the server", 501);
  let p;
  try { p = (await googleClient.verifyIdToken({ idToken: req.body.credential, audience: process.env.GOOGLE_CLIENT_ID })).getPayload(); }
  catch { return bad(res, "Invalid Google token", 401); }
  if (!p.email_verified) return bad(res, "Google email not verified", 401);
  let [u] = await q("SELECT * FROM users WHERE google_id=$1 OR email=$2", [p.sub, p.email.toLowerCase()]);
  if (!u) [u] = await q("INSERT INTO users(email,name,google_id,role) VALUES($1,$2,$3,$4) RETURNING *", [p.email.toLowerCase(), p.name || p.email, p.sub, ADMINS.includes(p.email.toLowerCase()) ? "admin" : "patient"]);
  else if (!u.google_id) await q("UPDATE users SET google_id=$1 WHERE id=$2", [p.sub, u.id]);
  res.json({ token: sign(u), user: pub(u) });
}));

app.get("/api/auth/me", auth, wrap(async (req, res) => {
  const [u] = await q("SELECT * FROM users WHERE id=$1", [req.user.id]);
  u ? res.json({ user: pub(u) }) : bad(res, "User not found", 401);
}));

// ---------- public config / catalogue ----------
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
app.get("/api/config", (_, res) => res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null }));
app.get("/api/treatments", wrap(async (req, res) => {
  const s = `%${(req.query.q || "").toString().toLowerCase()}%`;
  res.json(await q("SELECT id,slug,name,specialty,category,stay_days,base_cost FROM treatments WHERE lower(name) LIKE $1 OR lower(specialty) LIKE $1 ORDER BY category,name", [s]));
}));
app.get("/api/cities", wrap(async (_, res) => res.json(await q("SELECT city,state,tier,avg(lat) lat,avg(lng) lng FROM hospitals GROUP BY city,state,tier ORDER BY tier,city"))));

// ---------- cost ----------
app.post("/api/estimate", wrap(async (req, res) => {
  try {
    const r = await estimate(req.body || {});
    r ? res.json(r) : bad(res, "Unknown treatment", 404);
  } catch (e) { bad(res, e.message); }
}));

// crowd-sourced bill (feeds the calibration model)
app.post("/api/bills", auth, wrap(async (req, res) => {
  const { treatmentId, tier, type, amount } = req.body || {};
  if (!(amount > 0 && amount < 1e8) || ![1, 2, 3].includes(+tier) || !["government", "private", "corporate"].includes(type)) return bad(res, "Invalid bill data");
  await q("INSERT INTO bill_reports(treatment_id,user_id,tier,hospital_type,amount) VALUES($1,$2,$3,$4,$5)", [treatmentId, req.user.id, tier, type, amount]);
  clearCostCache();
  res.json({ ok: true });
}));

// ---------- discovery ----------
const km = (a, b, c, d) => {
  const r = (x) => (x * Math.PI) / 180, h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

async function search({ lat, lng, specialty, kind, type, city, maxKm, emergency, treatmentId, room }) {
  let rows = await q("SELECT * FROM hospitals WHERE verified");
  if (city) rows = rows.filter((h) => h.city.toLowerCase() === city.toLowerCase());
  if (specialty) rows = rows.filter((h) => h.specialties.includes(specialty));
  if (kind) rows = rows.filter((h) => h.kind === kind);
  if (type) rows = rows.filter((h) => h.type === type);
  if (emergency) rows = rows.filter((h) => h.emergency);
  rows = rows.map((h) => ({ ...h, distance_km: lat != null && lng != null ? +km(+lat, +lng, h.lat, h.lng).toFixed(1) : null }));
  if (maxKm) rows = rows.filter((h) => h.distance_km != null && h.distance_km <= +maxKm);
  if (treatmentId) for (const h of rows) h.estimate = (await estimate({ treatmentId, hospital: h, room: room || "semi" })).range;
  return rows;
}

app.get("/api/hospitals", wrap(async (req, res) => {
  const p = req.query;
  const rows = await search({ ...p, emergency: p.emergency === "1" });
  rows.sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9) || b.rating - a.rating);
  res.json(rows.slice(0, 60));
}));

app.get("/api/hospitals/:id", wrap(async (req, res) => {
  const [h] = await q("SELECT * FROM hospitals WHERE id=$1", [req.params.id]);
  if (!h) return bad(res, "Not found", 404);
  h.doctors = await q("SELECT * FROM doctors WHERE hospital_id=$1 ORDER BY name", [h.id]);
  res.json(h);
}));

app.get("/api/emergency", wrap(async (req, res) => {
  const { lat, lng } = req.query;
  const rows = (await search({ lat, lng, emergency: true })).sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9)).slice(0, 8);
  res.json({ helplines: { ambulance: "108", national_emergency: "112", women: "1091", child: "1098" }, hospitals: rows });
}));

// ---------- compare + recommend ----------
const WEIGHTS = { cost: 0.22, distance: 0.13, rating: 0.13, access: 0.1, outcomes: 0.25, experience: 0.1, reputation: 0.07 };
const norm = (v, min, max, invert) => (max === min ? 0.5 : invert ? (max - v) / (max - min) : (v - min) / (max - min));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const ROOMS = ["general", "semi", "private", "icu"];

app.post("/api/compare", wrap(async (req, res) => {
  const { treatmentId, ids, city, lat, lng, radiusKm, types, room = "semi", weights = {}, onlyBeds } = req.body || {};
  if (!treatmentId) return bad(res, "treatmentId required");
  if (!ROOMS.includes(room)) return bad(res, "Invalid room type");
  const [t] = await q("SELECT * FROM treatments WHERE id=$1", [treatmentId]);
  if (!t) return bad(res, "Unknown treatment", 404);
  let rows = await search({ lat, lng, city, treatmentId, room });
  rows = rows.filter((h) => h.specialties.includes(t.specialty) && (t.category !== "diagnostic" || h.kind === "diagnostic" || h.kind === "hospital"));
  if (Array.isArray(types) && types.length) rows = rows.filter((h) => types.includes(h.type));
  if (radiusKm && lat != null) rows = rows.filter((h) => h.distance_km != null && h.distance_km <= +radiusKm);
  if (ids?.length) rows = rows.filter((h) => ids.includes(h.id));
  // bed availability for the chosen room type; ICU needs an ICU
  for (const h of rows) h.beds = h.beds_by_type?.[room] || { total: 0, free: 0 };
  if (onlyBeds) rows = rows.filter((h) => h.beds.free > 0);
  if (!rows.length) return res.json({ treatment: t.name, specialty: t.specialty, results: [] });

  const idList = rows.map((h) => h.id);
  const [stats, news] = await Promise.all([
    q("SELECT * FROM hospital_stats WHERE specialty=$1 AND hospital_id = ANY($2)", [t.specialty, idList]),
    q("SELECT hospital_id,title,summary,source,sentiment,published_at,url,is_mock FROM hospital_news WHERE hospital_id = ANY($1) ORDER BY published_at DESC", [idList]),
  ]);
  const sBy = Object.fromEntries(stats.map((x) => [x.hospital_id, x]));
  const nBy = {}; for (const n of news) (nBy[n.hospital_id] ||= []).push(n);
  for (const h of rows) { h.stats = sBy[h.id] ? Object.fromEntries(Object.entries(sBy[h.id]).map(([k, v]) => [k, typeof v === "string" && /^[\d.]+$/.test(v) ? +v : v])) : null; h.news = (nBy[h.id] || []).slice(0, 4); }

  const w = { ...WEIGHTS, ...weights };
  const sum = Object.values(w).reduce((a, b) => a + +b, 0) || 1;
  const costs = rows.map((h) => h.estimate.mid), dists = rows.map((h) => h.distance_km ?? 0);
  const vols = rows.map((h) => h.stats?.annual_cases ?? 0), succ = rows.map((h) => h.stats?.success_rate ?? 0);
  const [cMin, cMax, dMin, dMax, vMin, vMax, sMin, sMax] = [Math.min(...costs), Math.max(...costs), Math.min(...dists), Math.max(...dists), Math.min(...vols), Math.max(...vols), Math.min(...succ), Math.max(...succ)];
  const access = (h) => (h.emergency ? 0.4 : 0) + (h.accreditation ? 0.3 : 0) + Math.min(h.services.length, 6) / 6 * 0.3;
  const cut60 = Date.now() - 60 * 864e5;
  const repu = (h) => { const r = h.news.filter((n) => +new Date(n.published_at) > cut60); return Math.max(0, Math.min(1, 0.6 + 0.2 * r.filter((n) => n.sentiment === "positive").length - 0.3 * r.filter((n) => n.sentiment === "negative").length)); };

  const results = rows.map((h) => {
    const st = h.stats;
    const parts = {
      cost: norm(h.estimate.mid, cMin, cMax, true), distance: lat != null ? norm(h.distance_km, dMin, dMax, true) : 0.5,
      rating: (h.rating - 3) / 2, access: access(h),
      outcomes: st ? (norm(st.success_rate, sMin, sMax) * 0.7 + (1 - Math.min(1, (st.complication_rate + st.mortality_rate) / 25)) * 0.3) : 0.4,
      experience: st ? norm(st.annual_cases, vMin, vMax) : 0.3, reputation: repu(h),
    };
    const score = Object.keys(parts).reduce((s, k) => s + ((w[k] ?? 0) / sum) * parts[k], 0);
    return { ...h, score: +(score * 100).toFixed(0), parts };
  }).sort((a, b) => b.score - a.score).slice(0, 10);

  // human-readable reasons, each compared to the average of the hospitals being compared
  const A = { cost: avg(costs), succ: avg(succ), vol: avg(vols), dist: avg(dists) };
  const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
  const best = results[0];
  results.forEach((h, i) => {
    h.rank = i + 1; const st = h.stats, why = [];
    if (st && st.success_rate >= A.succ + 1) why.push(`Success rate ${st.success_rate}% is ${(st.success_rate - A.succ).toFixed(1)} points above the average of ${A.succ.toFixed(1)}%`);
    if (st && st.annual_cases >= A.vol * 1.15) why.push(`Handles about ${st.annual_cases} ${t.specialty} cases a year, more experienced than most`);
    if (h.estimate.mid <= A.cost * 0.9) why.push(`Estimated cost ${money(h.estimate.mid)} is ${Math.round((1 - h.estimate.mid / A.cost) * 100)}% below the average`);
    if (h.accreditation) why.push(`${h.accreditation} accredited`);
    if (lat != null && h.distance_km != null && h.distance_km <= A.dist * 0.8) why.push(`Only ${h.distance_km} km away`);
    if (!h.news.some((n) => n.sentiment === "negative" && +new Date(n.published_at) > cut60)) why.push("No negative news in the last 60 days");
    const gaps = [];
    if (i > 0) {
      const b = best.stats, st2 = h.stats;
      if (st2 && b && b.success_rate - st2.success_rate >= 1) gaps.push(`success rate is ${(b.success_rate - st2.success_rate).toFixed(1)} points lower than #1`);
      if (h.estimate.mid > best.estimate.mid * 1.1) gaps.push(h.estimate.mid >= best.estimate.mid * 2 ? `costs ${(h.estimate.mid / best.estimate.mid).toFixed(1)}x as much as #1` : `costs ${Math.round((h.estimate.mid / best.estimate.mid - 1) * 100)}% more than #1`);
      if (st2 && b && st2.annual_cases < b.annual_cases * 0.8) gaps.push("handles fewer cases than #1");
      if (h.news.some((n) => n.sentiment === "negative" && +new Date(n.published_at) > cut60)) gaps.push("has recent negative news");
    }
    h.reasons = why.slice(0, 4); h.tradeoffs = gaps.slice(0, 3);
    h.why = (i === 0 ? "Best overall: " : `Ranks #${i + 1}: `) + (h.reasons.slice(0, 2).join("; ") || "balanced across cost, rating and distance") + ".";
  });
  res.json({
    treatment: t.name, specialty: t.specialty, room, weights: w, count: results.length, synthetic: true,
    summary: { avg_cost: Math.round(A.cost), avg_success: +A.succ.toFixed(1), avg_cases: Math.round(A.vol), total_matching: rows.length },
    results,
  });
}));

// ---------- find my doctor (MOCK data for any location) ----------
const mock = require("./lib/mockDoctors");
const DEFAULT_LOC = { lat: 23.2599, lng: 77.4126, label: "Bhopal" };
// lat/lng from the query, else a city we know, else a geocoded place name; null if nothing resolves
async function resolveLoc(p) {
  if (p.lat != null && p.lng != null && Number.isFinite(+p.lat) && Number.isFinite(+p.lng)) return { lat: +p.lat, lng: +p.lng, label: p.place || "your location" };
  if (!p.place) return null;
  const [c] = await q("SELECT city,avg(lat) lat,avg(lng) lng FROM hospitals WHERE lower(city)=lower($1) GROUP BY city", [p.place.toString().trim()]);
  if (c) return { lat: +c.lat, lng: +c.lng, label: c.city };
  const g = await Promise.race([require("./lib/places").geocode(p.place.toString()).catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
  return g ? { lat: g.lat, lng: g.lng, label: g.label } : null;
}
app.get("/api/find-doctors", wrap(async (req, res) => {
  const p = req.query;
  let loc = await resolveLoc(p);
  const located = !!loc;
  loc ||= DEFAULT_LOC; // mock data works anywhere: fall back to Bhopal when the place cannot be found
  const specialty = mock.SPECIALTIES.includes(p.specialty) ? p.specialty : null;
  const type = mock.FAC_TYPES.includes(p.type) ? p.type : null;
  const doctors = mock.generate({ ...loc, specialty, type, maxKm: p.maxKm, maxFee: p.maxFee, today: p.today === "1", sort: p.sort });
  res.json({ mock: true, location: { ...loc, found: located || !p.place }, count: doctors.length, doctors, analytics: mock.analytics(doctors, loc.lat, loc.lng) });
}));
app.get("/api/find-doctors/options", (_, res) => res.json({ specialties: mock.SPECIALTIES, types: mock.FAC_TYPES }));


// ---------- tests + local clinics (MOCK clinics for any location) ----------
app.get("/api/tests", wrap(async (_, res) => res.json(await q("SELECT id,slug,name,specialty,base_cost FROM treatments WHERE category='diagnostic' ORDER BY name"))));
app.get("/api/test-clinics", wrap(async (req, res) => {
  const p = req.query;
  const ids = (p.tests || "").toString().split(",").map(Number).filter(Number.isInteger).slice(0, 30);
  const all = await q("SELECT id,slug,name,base_cost FROM treatments WHERE category='diagnostic'");
  const tests = ids.length ? all.filter((t) => ids.includes(t.id)) : all;
  const loc0 = await resolveLoc(p), loc = loc0 || DEFAULT_LOC;
  const clinics = require("./lib/labs").generate({ ...loc, tests, type: p.type, maxKm: p.maxKm, sort: p.sort });
  res.json({ mock: true, location: { ...loc, found: !!loc0 || !p.place }, tests: tests.map((t) => ({ id: t.id, name: t.name })), count: clinics.length, clinics });
}));

// ---------- my test plan (monthly test budget) ----------
app.get("/api/test-plan", auth, wrap(async (req, res) => res.json(await q("SELECT p.treatment_id,p.times_per_month,t.name,t.base_cost FROM test_plans p JOIN treatments t ON t.id=p.treatment_id WHERE p.user_id=$1 ORDER BY t.name", [req.user.id]))));
app.put("/api/test-plan", auth, wrap(async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 40) : null;
  if (!items || items.some((i) => !Number.isInteger(+i.treatment_id) || !(+i.times_per_month >= 1 && +i.times_per_month <= 31))) return bad(res, "Invalid test plan");
  await q("DELETE FROM test_plans WHERE user_id=$1", [req.user.id]);
  for (const i of items) await q("INSERT INTO test_plans(user_id,treatment_id,times_per_month) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [req.user.id, +i.treatment_id, Math.round(+i.times_per_month)]);
  res.json({ ok: true });
}));

// ---------- medical expenses (per user) ----------
const EXP_CATS = ["test", "consultation", "treatment", "operation", "room", "medicine", "other"];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const expBody = (b = {}) => {
  const amount = Math.round(+b.amount), title = (b.title || "").toString().trim().slice(0, 120);
  if (!DAY.test(b.spent_on || "") || isNaN(new Date(b.spent_on))) return { error: "Valid date required" };
  if (!EXP_CATS.includes(b.category)) return { error: "Invalid category" };
  if (!title) return { error: "Title required" };
  if (!(amount >= 0 && amount <= 1e8)) return { error: "Amount must be between 0 and 10 crore" };
  return { v: [b.spent_on, b.category, title, (b.hospital || "").toString().slice(0, 120) || null, amount, (b.note || "").toString().slice(0, 500) || null] };
};
app.get("/api/expenses", auth, wrap(async (req, res) => {
  const month = (req.query.month || "").toString();
  if (!MONTH.test(month)) return bad(res, "month=YYYY-MM required");
  const from = `${month}-01`;
  const items = await q("SELECT id,to_char(spent_on,'YYYY-MM-DD') spent_on,category,title,hospital,amount,note FROM expenses WHERE user_id=$1 AND spent_on >= $2::date AND spent_on < ($2::date + interval '1 month') ORDER BY spent_on,id", [req.user.id, from]);
  const [b] = await q("SELECT amount FROM monthly_budgets WHERE user_id=$1 AND month=$2", [req.user.id, month]);
  const by_category = Object.fromEntries(EXP_CATS.map((c) => [c, 0])); let total = 0;
  for (const i of items) { by_category[i.category] += i.amount; total += i.amount; }
  res.json({ month, items, budget: b?.amount ?? null, total, by_category, categories: EXP_CATS });
}));
app.post("/api/expenses", auth, wrap(async (req, res) => {
  const { v, error } = expBody(req.body); if (error) return bad(res, error);
  const [row] = await q("INSERT INTO expenses(user_id,spent_on,category,title,hospital,amount,note) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id", [req.user.id, ...v]);
  res.json({ ok: true, id: row.id });
}));
app.put("/api/expenses/:id", auth, wrap(async (req, res) => {
  const { v, error } = expBody(req.body); if (error) return bad(res, error);
  const r = await q("UPDATE expenses SET spent_on=$3,category=$4,title=$5,hospital=$6,amount=$7,note=$8 WHERE id=$1 AND user_id=$2 RETURNING id", [+req.params.id, req.user.id, ...v]);
  r.length ? res.json({ ok: true }) : bad(res, "Not found", 404);
}));
app.delete("/api/expenses/:id", auth, wrap(async (req, res) => {
  const r = await q("DELETE FROM expenses WHERE id=$1 AND user_id=$2 RETURNING id", [+req.params.id, req.user.id]);
  r.length ? res.json({ ok: true }) : bad(res, "Not found", 404);
}));
app.put("/api/expenses-budget", auth, wrap(async (req, res) => {
  const { month } = req.body || {}, amount = Math.round(+req.body?.amount);
  if (!MONTH.test(month || "") || !(amount >= 0 && amount <= 1e8)) return bad(res, "Invalid budget");
  await q("INSERT INTO monthly_budgets(user_id,month,amount) VALUES($1,$2,$3) ON CONFLICT (user_id,month) DO UPDATE SET amount=EXCLUDED.amount", [req.user.id, month, amount]);
  res.json({ ok: true });
}));

// ---------- follow-up and medicine reminder calls (Sarvam voice agent) ----------
const REM = require("./lib/reminders");
const REM_LANGS = require("./lib/reminderCopy").LANGS;
app.get("/api/reminders", auth, wrap(async (req, res) => {
  const [r] = await q("SELECT phone,language,times,enabled,consent_at FROM med_reminders WHERE user_id=$1", [req.user.id]);
  const history = await q("SELECT slot_date::text AS date, slot_time AS time, status, created_at FROM reminder_calls WHERE user_id=$1 ORDER BY id DESC LIMIT 8", [req.user.id]);
  const ready = (await q("SELECT language FROM voice_agents")).map((x) => x.language);
  res.json({ reminder: r || null, history, ready, languages: Object.fromEntries(Object.entries(REM_LANGS).map(([k, v]) => [k, { name: v.name, native: v.native, text: v.text }])) });
}));
app.put("/api/reminders", auth, wrap(async (req, res) => {
  const b = req.body || {}, phone = REM.normPhone(b.phone), language = REM_LANGS[b.language] ? b.language : null;
  const times = [...new Set((Array.isArray(b.times) ? b.times : []).map(String))].sort();
  if (!phone) return bad(res, "Enter a valid 10-digit Indian mobile number");
  if (!language) return bad(res, "Choose a language");
  if (times.length > 4 || times.some((t) => !REM.hhmm.test(t))) return bad(res, "Choose up to 4 times (HH:MM)");
  const enabled = !!b.enabled;
  if (enabled && !times.length) return bad(res, "Add at least one time");
  if (enabled && !b.consent) return bad(res, "Please agree to receive reminder calls");
  if (enabled && !(await q("SELECT 1 FROM voice_agents WHERE language=$1", [language])).length) return bad(res, `The ${REM_LANGS[language].name} voice agent is not ready yet`, 503);
  await q(`INSERT INTO med_reminders(user_id,phone,language,times,enabled,consent_at,updated_at) VALUES($1,$2,$3,$4,$5,CASE WHEN $6 THEN now() END,now())
    ON CONFLICT (user_id) DO UPDATE SET phone=$2,language=$3,times=$4,enabled=$5,consent_at=CASE WHEN $6 THEN COALESCE(med_reminders.consent_at,now()) ELSE med_reminders.consent_at END,updated_at=now()`,
  [req.user.id, phone, language, times, enabled, !!b.consent]);
  res.json({ ok: true });
}));
// "call me now" so a user can hear what the reminder sounds like: only their own saved number, 3 a day
app.post("/api/reminders/test", auth, wrap(async (req, res) => {
  const [r] = await q("SELECT * FROM med_reminders WHERE user_id=$1 AND consent_at IS NOT NULL", [req.user.id]);
  if (!r) return bad(res, "Save your number and agree to the calls first");
  const { date } = REM.nowIst();
  const [{ n }] = await q("SELECT count(*)::int n FROM reminder_calls WHERE user_id=$1 AND slot_date=$2 AND slot_time LIKE 'test-%'", [req.user.id, date]);
  if (n >= 3) return bad(res, "You can request 3 test calls a day", 429);
  const out = await REM.claimAndCall(r, date, `test-${Date.now()}`);
  out?.ok ? res.json({ ok: true }) : bad(res, out?.error || "Could not place the call", 502);
}));

// ---------- safety check-in calls (user, then emergency contact) ----------
const CHK = require("./lib/checkin");
const RELATIONS = ["Parent", "Spouse", "Son or daughter", "Brother or sister", "Relative", "Friend", "Neighbour"];
app.get("/api/checkin", auth, wrap(async (req, res) => {
  const [settings] = await q("SELECT enabled,phone,language,interval_hours,first_time,contact_name,contact_relation,contact_phone,consent_at,contact_consent_at FROM checkin_settings WHERE user_id=$1", [req.user.id]);
  const rows = await q("SELECT language FROM voice_agents WHERE language LIKE 'checkin:%'");
  const ready = rows.map((r) => r.language.slice(8)).filter((l) => REM_LANGS[l]);
  const both = [];
  for (const l of ready) if ((await q("SELECT 1 FROM voice_agents WHERE language=$1", [`contact:${l}`])).length) both.push(l);
  const runs = await q(`SELECT r.id, r.slot_date::text AS date, r.slot_time AS time, r.state, r.attempts, r.contact_attempts, r.created_at,
      COALESCE((SELECT json_agg(json_build_object('kind',c.kind,'n',c.attempt_no,'status',c.status,'at',c.placed_at) ORDER BY c.id) FROM checkin_calls c WHERE c.run_id=r.id),'[]') AS calls
    FROM checkin_runs r WHERE r.user_id=$1 ORDER BY r.id DESC LIMIT 12`, [req.user.id]);
  res.json({ settings: settings || null, ready: both, languages: Object.fromEntries(both.map((l) => [l, { name: REM_LANGS[l].name, native: REM_LANGS[l].native }])), relations: RELATIONS, runs, max_tries: CHK.MAX_TRIES, retry_gap_min: CHK.RETRY_GAP_MIN });
}));
app.put("/api/checkin", auth, wrap(async (req, res) => {
  const b = req.body || {}, phone = REM.normPhone(b.phone), language = REM_LANGS[b.language] ? b.language : null;
  const interval = +b.interval_hours === 12 ? 12 : 24, first = REM.hhmm.test(b.first_time || "") ? b.first_time : null;
  const enabled = !!b.enabled;
  if (!phone) return bad(res, "Enter a valid 10-digit Indian mobile number for the check-in calls");
  if (!language) return bad(res, "Choose a language");
  if (!first) return bad(res, "Choose the time of the first call");
  const cphone = b.contact_phone ? REM.normPhone(b.contact_phone) : null;
  if (b.contact_phone && !cphone) return bad(res, "Enter a valid 10-digit mobile number for the emergency contact");
  const cname = String(b.contact_name || "").trim().slice(0, 60), crel = RELATIONS.includes(b.contact_relation) ? b.contact_relation : null;
  if (cphone && (!cname || !crel)) return bad(res, "Add the contact's name and how they are related to you");
  if (cphone && cphone === phone) return bad(res, "The emergency contact must be a different number from yours");
  if (enabled && !b.consent) return bad(res, "Please agree to receive check-in calls");
  if (enabled && cphone && !b.contact_consent) return bad(res, "Please confirm that your emergency contact knows and agrees to be called");
  if (enabled && !(await q("SELECT 1 FROM voice_agents WHERE language=$1", [`checkin:${language}`])).length) return bad(res, "The check-in agent for this language is not ready yet", 503);
  await q(`INSERT INTO checkin_settings(user_id,enabled,phone,language,interval_hours,first_time,contact_name,contact_relation,contact_phone,consent_at,contact_consent_at,updated_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $10 THEN now() END,CASE WHEN $11 THEN now() END,now())
    ON CONFLICT (user_id) DO UPDATE SET enabled=$2,phone=$3,language=$4,interval_hours=$5,first_time=$6,contact_name=$7,contact_relation=$8,contact_phone=$9,
      consent_at=CASE WHEN $10 THEN COALESCE(checkin_settings.consent_at,now()) ELSE checkin_settings.consent_at END,
      contact_consent_at=CASE WHEN $9 IS NULL THEN NULL WHEN $11 THEN COALESCE(checkin_settings.contact_consent_at,now()) ELSE checkin_settings.contact_consent_at END, updated_at=now()`,
  [req.user.id, enabled, phone, language, interval, first, cname || null, crel, cphone, !!b.consent, !!b.contact_consent]);
  res.json({ ok: true });
}));
app.post("/api/checkin/test", auth, wrap(async (req, res) => { try { await CHK.testCall(req.user.id); res.json({ ok: true }); } catch (e) { bad(res, e.message, e.status || 500); } }));

// ---------- dashboard analytics (one call for every chart on the home screen) ----------
app.get("/api/dashboard", auth, wrap(async (req, res) => {
  const uid = req.user.id, { date } = REM.nowIst(), month = date.slice(0, 7);
  const [exp6, byCat, budget] = await Promise.all([
    q("SELECT to_char(spent_on,'YYYY-MM') m, sum(amount)::int total FROM expenses WHERE user_id=$1 AND spent_on >= (date_trunc('month', $2::date) - interval '5 months') GROUP BY 1 ORDER BY 1", [uid, date]),
    q("SELECT category, sum(amount)::int total, count(*)::int n FROM expenses WHERE user_id=$1 AND to_char(spent_on,'YYYY-MM')=$2 GROUP BY 1 ORDER BY 2 DESC", [uid, month]),
    q("SELECT amount FROM monthly_budgets WHERE user_id=$1 AND month=$2", [uid, month]),
  ]);
  // six month series with zeros for empty months
  const series = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 - (5 - i), 1)); const m = d.toISOString().slice(0, 7); return { month: m, total: exp6.find((x) => x.m === m)?.total || 0 }; });
  const [rem] = await q("SELECT phone,language,times,enabled,to_char(updated_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS since, (extract(hour from updated_at AT TIME ZONE 'Asia/Kolkata')*60 + extract(minute from updated_at AT TIME ZONE 'Asia/Kolkata'))::int AS since_min FROM med_reminders WHERE user_id=$1", [uid]);
  const calls = await q("SELECT slot_date::text d, status, count(*)::int n FROM reminder_calls WHERE user_id=$1 AND slot_date >= $2::date - 13 AND slot_time NOT LIKE 'test-%' GROUP BY 1,2", [uid, date]);
  const nowMin = REM.nowIst().minutes;
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8) - (13 - i))).toISOString().slice(0, 10); return { date: d, placed: calls.find((c) => c.d === d && c.status === "placed")?.n || 0, failed: calls.find((c) => c.d === d && c.status === "failed")?.n || 0,
    // planned = slots that should have fired: only from the day the schedule was saved, and today only those already past
    planned: rem?.enabled && d >= rem.since ? rem.times.filter((t) => { const m = +t.slice(0, 2) * 60 + +t.slice(3); return (d !== date || m <= nowMin) && (d !== rem.since || m >= rem.since_min); }).length : 0 };
  });
  const { minutes } = REM.nowIst(); let next = null;
  if (rem?.enabled && rem.times.length) { const sorted = [...rem.times].sort(), t = sorted.find((x) => +x.slice(0, 2) * 60 + +x.slice(3) > minutes); next = t ? { when: "today", time: t } : { when: "tomorrow", time: sorted[0] }; }
  const appts = await q("SELECT id,clinic_name,specialty,scheduled_at,status FROM appointments WHERE user_id=$1 ORDER BY scheduled_at", [uid]);
  const nowD = new Date(), upcoming = appts.filter((a) => new Date(a.scheduled_at) >= nowD && a.status !== "cancelled").slice(0, 5);
  const repRows = await q("SELECT id FROM reports WHERE user_id=$1 ORDER BY report_date DESC NULLS LAST, id DESC LIMIT 6", [uid]);
  const reports = []; for (const { id } of repRows) { const r = await loadReport(uid, id); reports.push({ id, date: r.report_date, title: r.meta.report_type || r.filename || "Report", total: r.tests.length, abnormal: r.tests.filter((t) => t.status !== "normal").length }); }
  const plan = await q("SELECT p.times_per_month n, t.base_cost FROM test_plans p JOIN treatments t ON t.id=p.treatment_id WHERE p.user_id=$1", [uid]);
  res.json({
    month, expenses: { total: byCat.reduce((s, x) => s + x.total, 0), budget: budget[0]?.amount ?? null, by_category: byCat, series, previous: series[4].total },
    reminders: rem ? { enabled: rem.enabled, language: rem.language, times: rem.times, next, days, placed_14d: days.reduce((s, d) => s + d.placed, 0), planned_14d: days.reduce((s, d) => s + d.planned, 0), failed_14d: days.reduce((s, d) => s + d.failed, 0) } : null,
    appointments: { upcoming, total: appts.length, by_status: Object.entries(appts.reduce((o, a) => ((o[a.status] = (o[a.status] || 0) + 1), o), {})).map(([status, n]) => ({ status, n })) },
    reports: reports.reverse(), tests: { count: plan.length, est_monthly: plan.reduce((s, x) => s + x.n * x.base_cost, 0) },
  });
}));

// ---------- assistant ----------
app.post("/api/assistant", wrap(async (req, res) => {
  const message = (req.body?.message || "").toString().trim().slice(0, 1000);
  if (!message) return bad(res, "Message required");
  const out = await respond(message);
  if (req.headers.authorization) {
    try {
      const u = jwt.verify(req.headers.authorization.replace("Bearer ", ""), SECRET);
      await q("INSERT INTO chat_messages(user_id,role,content) VALUES($1,'user',$2),($1,'assistant',$3)", [u.id, message, out.reply]);
    } catch { /* anonymous chat is fine */ }
  }
  res.json(out);
}));
app.get("/api/assistant/history", auth, wrap(async (req, res) =>
  res.json(await q("SELECT role,content,created_at FROM chat_messages WHERE user_id=$1 ORDER BY id DESC LIMIT 50", [req.user.id]))));

// ---------- unreliable-claim / overpricing check ----------
const RED = [
  [/guarantee(d)?\s*(100%\s*)?(cure|result)|100%\s*cure|पक्का\s*इलाज/i, "Promises a guaranteed cure, which no ethical provider can do"],
  [/miracle|chamatkar|चमत्कार|secret\s*(formula|remedy)/i, "Uses miracle/secret-remedy language"],
  [/(pay|deposit|transfer).{0,30}(advance|upfront|immediately)|advance\s*payment/i, "Demands advance payment before treatment"],
  [/(upi|gpay|phonepe|paytm).{0,30}(personal|this number)/i, "Asks for payment to a personal UPI/number"],
  [/limited\s*(time|seats|offer)|only\s*today|hurry|आज\s*ही/i, "Creates artificial urgency"],
  [/no\s*(side\s*effects?|need\s*(of\s*)?(doctor|test))|stop\s*(your\s*)?medic/i, "Tells you to skip doctors, tests or medicines"],
  [/(cure|reverse)s?\s*(cancer|diabetes|hiv|kidney)/i, "Claims to cure a serious chronic disease"],
];
app.post("/api/verify-claim", wrap(async (req, res) => {
  const { text = "", treatmentId, tier = 2, type = "private", quoted } = req.body || {};
  const flags = RED.filter(([re]) => re.test(text)).map(([, m]) => m);
  let price = null;
  if (treatmentId && quoted > 0) {
    const e = await estimate({ treatmentId, tier, type });
    if (e) {
      const ratio = quoted / e.range.mid;
      const verdict = ratio > 1.6 ? "much higher than expected" : ratio > 1.25 ? "somewhat high" : ratio < 0.4 ? "suspiciously low" : "within the usual range";
      if (ratio > 1.6) flags.push("Quoted price is far above the indicative range");
      if (ratio < 0.4) flags.push("Quoted price is far below the indicative range (possible bait pricing or incomplete quote)");
      price = { quoted, expected: e.range, ratio: +ratio.toFixed(2), verdict };
    }
  }
  const risk = flags.length >= 3 ? "high" : flags.length ? "medium" : "low";
  res.json({ risk, flags, price, note: "Heuristic check, not proof of fraud. Verify the provider with your state medical council / NABH listing." });
}));

// ---------- pricing page: waitlist and pilot requests (public, no login) ----------
const LEAD_KINDS = ["plus", "family", "clinic", "organisation", "programme", "other"];
app.post("/api/leads", rateLimit({ windowMs: 60 * 60_000, limit: 8, message: { error: "Too many requests from this network. Please try again later." } }), wrap(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // hidden field that only bots fill in
  const kind = LEAD_KINDS.includes(b.kind) ? b.kind : "other", name = String(b.name || "").trim().slice(0, 80);
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120), phone = b.phone ? REM.normPhone(b.phone) : null;
  if (!name) return bad(res, "Please tell us your name");
  if (!email && !phone) return bad(res, "Add an email or a mobile number so we can reach you");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad(res, "That email does not look right");
  if (b.phone && !phone) return bad(res, "Enter a valid 10-digit mobile number");
  if (!b.consent) return bad(res, "Please agree that we may contact you about this request");
  await q("INSERT INTO leads(kind,name,organisation,email,phone,message) VALUES($1,$2,$3,$4,$5,$6)", [kind, name, String(b.organisation || "").trim().slice(0, 120) || null, email || null, phone, String(b.message || "").trim().slice(0, 1000) || null]);
  res.json({ ok: true });
}));
app.get("/api/admin/leads", auth, admin, wrap(async (_, res) => res.json(await q("SELECT id,kind,name,organisation,email,phone,message,created_at FROM leads ORDER BY id DESC LIMIT 200"))));

// ---------- reports ----------
app.post("/api/reports", auth, wrap(async (req, res) => {
  const text = (req.body?.text || "").toString().slice(0, 20000);
  if (text.trim().length < 10) return bad(res, "No readable text found in the report");
  const s = summarize(text);
  const [r] = await q("INSERT INTO reports(user_id,filename,extracted_text,summary) VALUES($1,$2,$3,$4) RETURNING id,created_at", [req.user.id, (req.body.filename || "").toString().slice(0, 200), text, s]);
  res.json({ id: r.id, ...s });
}));
const RAI = require("./lib/reportAI");
const { loadReport } = require("./lib/reportStore");
const today10 = () => new Date().toISOString().slice(0, 10);
const MIMES = { "image/png": 1, "image/jpeg": 1, "image/webp": 1, "application/pdf": 1 };

app.post("/api/reports/analyze", auth, express.json({ limit: "9mb" }), wrap(async (req, res) => {
  const { image, text = "", filename = "", report_date } = req.body || {};
  const lang = RAI.LANGS[req.body?.language] ? req.body.language : "en";
  let img = null;
  if (image) {
    const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(image);
    if (!m || !MIMES[m[1]] || m[2].length > 8_500_000) return bad(res, "Upload a PNG, JPG, WEBP or PDF smaller than 6 MB");
    img = { mimeType: m[1], data: m[2] };
  }
  const t = text.toString().slice(0, 20000);
  if (!img && t.trim().length < 10) return bad(res, "Upload a report photo or paste its text");
  let d, narrative, ai = true;
  try {
    d = await RAI.extract({ image: img, text: t });
    if (!d.tests.length) return bad(res, "Could not find any lab values in this file. Try a clearer, straight photo of the full page.", 422);
    narrative = await RAI.narrate(d, lang);
  } catch (e) {
    if (e.code !== "AI_UNAVAILABLE" || img || !t) return bad(res, e.message, e.code === "AI_UNAVAILABLE" ? 503 : 500);
    ai = false; const f = RAI.fallback(t); d = f; narrative = f.summary; // text only: regex fallback in English
    if (!d.tests.length) return bad(res, "No known lab values were recognised in the text", 422);
  }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(report_date || "") ? report_date : /^\d{4}-\d{2}-\d{2}$/.test(d.meta?.report_date || "") ? d.meta.report_date : today10();
  const store = { meta: d.meta || {}, tests: d.tests, medicines_listed: d.medicines_listed || [], narrative: { [ai ? lang : "en"]: narrative }, ai };
  const [row] = await q("INSERT INTO reports(user_id,filename,extracted_text,summary,report_date,file_data,file_mime,language) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", [req.user.id, filename.toString().slice(0, 200), t || null, store, date, img ? Buffer.from(img.data, "base64") : null, img?.mimeType || null, ai ? lang : "en"]);
  res.json({ id: row.id, filename, report_date: date, ...store, language: ai ? lang : "en", disclaimer: RAI.DISCLAIMER });
}));

app.get("/api/reports", auth, wrap(async (req, res) => {
  const rows = await q("SELECT id, (file_data IS NOT NULL) AS has_file FROM reports WHERE user_id=$1 ORDER BY report_date DESC NULLS LAST, id DESC", [req.user.id]);
  const out = [];
  for (const { id, has_file } of rows) { const r = await loadReport(req.user.id, id); out.push({ has_file, id: r.id, filename: r.filename, report_date: r.report_date, created_at: r.created_at, report_type: r.meta.report_type || null, lab: r.meta.lab || null, test_count: r.tests.length, abnormal_count: r.tests.filter((t) => t.status !== "normal").length }); }
  res.json(out);
}));
app.get("/api/reports/:id", auth, wrap(async (req, res) => { const r = await loadReport(req.user.id, req.params.id); r ? res.json({ ...r, disclaimer: RAI.DISCLAIMER }) : bad(res, "Not found", 404); }));
app.put("/api/reports/:id", auth, wrap(async (req, res) => {
  const date = req.body?.report_date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || isNaN(new Date(date))) return bad(res, "Valid date required");
  const r = await q("UPDATE reports SET report_date=$3 WHERE id=$1 AND user_id=$2 RETURNING id", [+req.params.id, req.user.id, date]);
  r.length ? res.json({ ok: true }) : bad(res, "Not found", 404);
}));
// write the summary in another language from the values already saved (no re-upload)
app.post("/api/reports/:id/narrate", auth, wrap(async (req, res) => {
  const lang = RAI.LANGS[req.body?.language] ? req.body.language : null;
  if (!lang) return bad(res, "Unsupported language");
  const r = await loadReport(req.user.id, req.params.id);
  if (!r) return bad(res, "Not found", 404);
  if (r.narrative[lang]?.overview) return res.json({ language: lang, narrative: r.narrative[lang] });
  try {
    const n = await RAI.narrate(r, lang);
    const [row] = await q("SELECT summary FROM reports WHERE id=$1", [r.id]);
    const base = row.summary?.tests ? row.summary : { meta: r.meta, tests: r.tests, medicines_listed: r.medicines_listed, narrative: r.narrative };
    base.narrative = { ...(base.narrative || {}), [lang]: n };
    await q("UPDATE reports SET summary=$2 WHERE id=$1", [r.id, base]);
    res.json({ language: lang, narrative: n });
  } catch (e) { bad(res, e.message, 503); }
}));
app.post("/api/reports/compare", auth, wrap(async (req, res) => {
  const lang = RAI.LANGS[req.body?.language] ? req.body.language : "en";
  const [cur, prev] = await Promise.all([loadReport(req.user.id, req.body?.currentId), loadReport(req.user.id, req.body?.previousId)]);
  if (!cur || !prev) return bad(res, "Choose two of your saved reports", 404);
  if (cur.id === prev.id) return bad(res, "Choose two different reports");
  const [older, newer] = cur.report_date >= prev.report_date ? [prev, cur] : [cur, prev]; // always older -> newer, whatever order was picked
  const d = RAI.diff(newer, older);
  let narrative = null;
  if (d.rows.length) try { narrative = await RAI.narrateCompare(d, lang, { before: older.report_date, now: newer.report_date }); } catch (e) { console.error("compare narrative:", e.message); }
  const out = { language: lang, older: { id: older.id, date: older.report_date, filename: older.filename }, newer: { id: newer.id, date: newer.report_date, filename: newer.filename }, ...d, narrative, disclaimer: RAI.DISCLAIMER };
  await q("INSERT INTO report_comparisons(user_id,newer_id,older_id,language,result) VALUES($1,$2,$3,$4,$5) ON CONFLICT (user_id,newer_id,older_id,language) DO UPDATE SET result=$5, created_at=now()", [req.user.id, newer.id, older.id, lang, out]);
  res.json(out);
}));
// the original upload, kept with the report (only its owner can fetch it)
app.get("/api/reports/:id/file", auth, wrap(async (req, res) => {
  const [r] = await q("SELECT file_data, file_mime, filename FROM reports WHERE id=$1 AND user_id=$2", [+req.params.id, req.user.id]);
  if (!r?.file_data) return bad(res, "No file saved for this report", 404);
  res.set({ "Content-Type": r.file_mime || "application/octet-stream", "Cache-Control": "private, max-age=3600", "Content-Disposition": "inline" }).send(r.file_data);
}));
// saved comparisons and voice conversations (the "Past reports" page)
app.get("/api/report-comparisons", auth, wrap(async (req, res) => res.json(await q(
  `SELECT c.id, c.language, c.created_at, c.newer_id, c.older_id, c.result->>'overall' AS overall, c.result->'counts' AS counts,
          to_char(n.report_date,'YYYY-MM-DD') AS newer_date, to_char(o.report_date,'YYYY-MM-DD') AS older_date, n.filename AS newer_name, o.filename AS older_name
   FROM report_comparisons c JOIN reports n ON n.id=c.newer_id JOIN reports o ON o.id=c.older_id WHERE c.user_id=$1 ORDER BY c.created_at DESC`, [req.user.id]))));
app.get("/api/report-comparisons/:id", auth, wrap(async (req, res) => { const [c] = await q("SELECT result FROM report_comparisons WHERE id=$1 AND user_id=$2", [+req.params.id, req.user.id]); c ? res.json(c.result) : bad(res, "Not found", 404); }));
app.delete("/api/report-comparisons/:id", auth, wrap(async (req, res) => { await q("DELETE FROM report_comparisons WHERE id=$1 AND user_id=$2", [+req.params.id, req.user.id]); res.json({ ok: true }); }));
app.get("/api/voice-sessions", auth, wrap(async (req, res) => res.json(await q(
  `SELECT v.id, v.kind, v.language, v.guide, v.started_at, v.ended_at, v.transcript, v.report_id, to_char(r.report_date,'YYYY-MM-DD') AS report_date, r.filename AS report_name
   FROM voice_sessions v LEFT JOIN reports r ON r.id=v.report_id WHERE v.user_id=$1 ORDER BY v.started_at DESC LIMIT 100`, [req.user.id]))));
app.delete("/api/voice-sessions/:id", auth, wrap(async (req, res) => { await q("DELETE FROM voice_sessions WHERE id=$1 AND user_id=$2", [+req.params.id, req.user.id]); res.json({ ok: true }); }));
app.delete("/api/reports/:id", auth, wrap(async (req, res) => { await q("DELETE FROM reports WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]); res.json({ ok: true }); }));
app.get("/api/report-languages", (_, res) => res.json(RAI.LANGS));

// turns coordinates into a place name for the profile page (OpenStreetMap Nominatim; the coordinates are not stored by this route)
app.get("/api/geo/reverse", auth, wrap(async (req, res) => {
  const lat = +req.query.lat, lng = +req.query.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return bad(res, "Invalid location");
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`, { headers: { "User-Agent": "NuroCare/1.0 (health navigation app)" }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return bad(res, "Could not look up this place right now", 502);
  const j = await r.json(), a = j.address || {};
  const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district || "";
  res.json({ label: j.display_name || "", city, area: a.suburb || a.neighbourhood || a.road || "", district: a.state_district || a.county || "", state: a.state || "", postcode: a.postcode || "" });
}));

// ---------- profile (consent-gated) + privacy ----------
app.get("/api/profile", auth, wrap(async (req, res) => res.json((await q("SELECT * FROM profiles WHERE user_id=$1", [req.user.id]))[0] || { consent: false })));
app.put("/api/profile", auth, wrap(async (req, res) => {
  const { age, gender, city, conditions, allergies, consent } = req.body || {};
  const lat = Number.isFinite(+req.body?.latitude) && req.body?.latitude !== "" && req.body?.latitude != null ? +req.body.latitude : null, lng = Number.isFinite(+req.body?.longitude) && req.body?.longitude !== "" && req.body?.longitude != null ? +req.body.longitude : null;
  const geoOk = lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  if (!consent) {
    await q("DELETE FROM profiles WHERE user_id=$1", [req.user.id]);
    return res.json({ consent: false, note: "Consent not given: health profile data was not stored." });
  }
  const [p] = await q(
    `INSERT INTO profiles(user_id,age,gender,city,conditions,allergies,consent,consent_at,latitude,longitude,location_label,location_at) VALUES($1,$2,$3,$4,$5,$6,true,now(),$7,$8,$9,CASE WHEN $7::float8 IS NOT NULL THEN now() END)
     ON CONFLICT(user_id) DO UPDATE SET age=$2,gender=$3,city=$4,conditions=$5,allergies=$6,consent=true,updated_at=now(),latitude=$7,longitude=$8,location_label=$9,
       location_at=CASE WHEN $7::float8 IS NULL THEN NULL WHEN profiles.latitude IS DISTINCT FROM $7 OR profiles.longitude IS DISTINCT FROM $8 THEN now() ELSE profiles.location_at END RETURNING *`,
    [req.user.id, +age || null, gender || null, city || null, (conditions || "").slice(0, 500), (allergies || "").slice(0, 500), geoOk ? lat : null, geoOk ? lng : null, geoOk ? String(req.body.location_label || "").slice(0, 200) || null : null]);
  res.json(p);
}));
app.get("/api/me/export", auth, wrap(async (req, res) => {
  const id = req.user.id;
  res.json({
    user: (await q("SELECT id,email,name,role,created_at FROM users WHERE id=$1", [id]))[0], profile: (await q("SELECT * FROM profiles WHERE user_id=$1", [id]))[0] || null,
    plans: await q("SELECT * FROM plans WHERE user_id=$1", [id]), appointments: await q("SELECT * FROM appointments WHERE user_id=$1", [id]), expenses: await q("SELECT * FROM expenses WHERE user_id=$1", [id]), monthly_budgets: await q("SELECT * FROM monthly_budgets WHERE user_id=$1", [id]), test_plan: await q("SELECT * FROM test_plans WHERE user_id=$1", [id]), checkin: (await q("SELECT enabled,phone,language,interval_hours,first_time,contact_name,contact_relation,contact_phone,consent_at,contact_consent_at FROM checkin_settings WHERE user_id=$1", [id]))[0] || null, checkin_runs: await q("SELECT slot_date,slot_time,state,attempts,contact_attempts,created_at FROM checkin_runs WHERE user_id=$1", [id]), reports: await q("SELECT id,filename,report_date,summary,created_at FROM reports WHERE user_id=$1", [id]), report_comparisons: await q("SELECT id,newer_id,older_id,language,result,created_at FROM report_comparisons WHERE user_id=$1", [id]), voice_sessions: await q("SELECT id,kind,report_id,compare_id,language,guide,transcript,started_at,ended_at FROM voice_sessions WHERE user_id=$1", [id]), reminders: await q("SELECT phone,language,times,enabled,consent_at FROM med_reminders WHERE user_id=$1", [id]), reports: await q("SELECT * FROM reports WHERE user_id=$1", [id]), chats: await q("SELECT * FROM chat_messages WHERE user_id=$1", [id]),
  });
}));
app.delete("/api/me", auth, wrap(async (req, res) => { await q("DELETE FROM users WHERE id=$1", [req.user.id]); res.json({ ok: true }); }));

// ---------- plans, budget, reminders ----------
const ownPlan = async (req, res) => {
  const [p] = await q("SELECT * FROM plans WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  if (!p) bad(res, "Plan not found", 404);
  return p;
};
app.get("/api/plans", auth, wrap(async (req, res) => {
  const plans = await q(`SELECT p.*, t.name AS treatment_name, h.name AS hospital_name,
    coalesce((SELECT sum(amount) FROM plan_items WHERE plan_id=p.id AND kind='expense'),0)::int AS spent
    FROM plans p LEFT JOIN treatments t ON t.id=p.treatment_id LEFT JOIN hospitals h ON h.id=p.hospital_id WHERE p.user_id=$1 ORDER BY p.id DESC`, [req.user.id]);
  res.json(plans);
}));
app.post("/api/plans", auth, wrap(async (req, res) => {
  const { title, treatmentId, hospitalId, room = "semi" } = req.body || {};
  if (!(title || "").trim()) return bad(res, "Title required");
  let budget = +req.body.budget || 0;
  if (!budget && treatmentId) {
    const [h] = hospitalId ? await q("SELECT * FROM hospitals WHERE id=$1", [hospitalId]) : [];
    const e = await estimate({ treatmentId, hospital: h, room, tier: 2, type: "private" });
    budget = e ? e.range.high : 0;
  }
  const [p] = await q("INSERT INTO plans(user_id,title,treatment_id,hospital_id,budget) VALUES($1,$2,$3,$4,$5) RETURNING *", [req.user.id, title.trim(), treatmentId || null, hospitalId || null, budget]);
  res.json(p);
}));
app.get("/api/plans/:id", auth, wrap(async (req, res) => {
  const p = await ownPlan(req, res); if (!p) return;
  p.items = await q("SELECT * FROM plan_items WHERE plan_id=$1 ORDER BY due_at NULLS LAST, id", [p.id]);
  res.json(p);
}));
app.delete("/api/plans/:id", auth, wrap(async (req, res) => { await q("DELETE FROM plans WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]); res.json({ ok: true }); }));
app.post("/api/plans/:id/items", auth, wrap(async (req, res) => {
  const p = await ownPlan(req, res); if (!p) return;
  const { kind, title, due_at, amount } = req.body || {};
  if (!["consultation", "test", "expense", "followup"].includes(kind) || !(title || "").trim()) return bad(res, "Invalid item");
  const [i] = await q("INSERT INTO plan_items(plan_id,kind,title,due_at,amount) VALUES($1,$2,$3,$4,$5) RETURNING *", [p.id, kind, title.trim(), due_at || null, +amount || 0]);
  res.json(i);
}));
app.patch("/api/plan-items/:id", auth, wrap(async (req, res) => {
  const [i] = await q(`UPDATE plan_items SET done=$1 FROM plans WHERE plan_items.id=$2 AND plans.id=plan_items.plan_id AND plans.user_id=$3 RETURNING plan_items.*`, [!!req.body.done, req.params.id, req.user.id]);
  i ? res.json(i) : bad(res, "Not found", 404);
}));
app.delete("/api/plan-items/:id", auth, wrap(async (req, res) => {
  await q("DELETE FROM plan_items USING plans WHERE plan_items.id=$1 AND plans.id=plan_items.plan_id AND plans.user_id=$2", [req.params.id, req.user.id]);
  res.json({ ok: true });
}));
app.get("/api/plan-reminders", auth, wrap(async (req, res) => res.json(await q(
  `SELECT i.id,i.title,i.kind,i.due_at,p.title AS plan FROM plan_items i JOIN plans p ON p.id=i.plan_id
   WHERE p.user_id=$1 AND NOT i.done AND i.due_at IS NOT NULL AND i.due_at < now() + interval '7 days' ORDER BY i.due_at`, [req.user.id]))));

// ---------- appointments (requests saved in the user's account; the clinic is confirmed by phone) ----------
app.get("/api/appointments", auth, wrap(async (req, res) => res.json(await q("SELECT * FROM appointments WHERE user_id=$1 ORDER BY scheduled_at", [req.user.id]))));
app.post("/api/appointments", auth, wrap(async (req, res) => {
  const b = req.body || {}, when = new Date(b.scheduled_at);
  if (!(b.clinic_name || "").trim() || isNaN(when) || when < new Date(Date.now() - 60_000)) return bad(res, "Clinic and a future date/time are required");
  const [a] = await q(
    `INSERT INTO appointments(user_id,clinic_name,specialty,concern,phone,address,lat,lng,scheduled_at,patient_name,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [req.user.id, b.clinic_name.slice(0, 200), b.specialty || null, (b.concern || "").slice(0, 200) || null, b.phone || null, b.address || null,
      Number.isFinite(b.lat) ? b.lat : null, Number.isFinite(b.lng) ? b.lng : null, when, (b.patient_name || "").slice(0, 100) || null, (b.note || "").slice(0, 500) || null]);
  res.json(a);
}));
app.patch("/api/appointments/:id", auth, wrap(async (req, res) => {
  if (!["requested", "confirmed", "completed", "cancelled"].includes(req.body.status)) return bad(res, "Invalid status");
  const [a] = await q("UPDATE appointments SET status=$1 WHERE id=$2 AND user_id=$3 RETURNING *", [req.body.status, req.params.id, req.user.id]);
  a ? res.json(a) : bad(res, "Not found", 404);
}));
app.delete("/api/appointments/:id", auth, wrap(async (req, res) => { await q("DELETE FROM appointments WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]); res.json({ ok: true }); }));

// ---------- admin portal ----------
const ADM = [auth, admin];
app.get("/api/admin/stats", ...ADM, wrap(async (_, res) => res.json((await q(
  `SELECT (SELECT count(*) FROM users)::int users,(SELECT count(*) FROM hospitals)::int hospitals,(SELECT count(*) FROM treatments)::int treatments,
   (SELECT count(*) FROM plans)::int plans,(SELECT count(*) FROM bill_reports WHERE NOT synthetic)::int real_bills`))[0])));
const HF = ["name", "kind", "city", "state", "tier", "type", "lat", "lng", "specialties", "services", "rating", "accreditation", "phone", "address", "emergency", "beds_available", "verified"];
const hv = (b) => HF.map((f) => (["specialties", "services"].includes(f) ? (Array.isArray(b[f]) ? b[f] : String(b[f] || "").split(",").map((s) => s.trim()).filter(Boolean)) : b[f] === "" ? null : b[f] ?? null));
app.get("/api/admin/hospitals", ...ADM, wrap(async (_, res) => res.json(await q("SELECT * FROM hospitals ORDER BY id DESC LIMIT 200"))));
app.post("/api/admin/hospitals", ...ADM, wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.city || ![1, 2, 3].includes(+b.tier) || !["government", "private", "corporate"].includes(b.type)) return bad(res, "name, city, tier (1-3) and type are required");
  const [h] = await q(`INSERT INTO hospitals(${HF.join(",")},source) VALUES(${HF.map((_, i) => "$" + (i + 1)).join(",")},'admin entry') RETURNING *`, hv({ kind: "hospital", verified: true, ...b }));
  res.json(h);
}));
app.put("/api/admin/hospitals/:id", ...ADM, wrap(async (req, res) => {
  const [h] = await q(`UPDATE hospitals SET ${HF.map((f, i) => `${f}=$${i + 1}`).join(",")} WHERE id=$${HF.length + 1} RETURNING *`, [...hv(req.body || {}), req.params.id]);
  h ? res.json(h) : bad(res, "Not found", 404);
}));
app.delete("/api/admin/hospitals/:id", ...ADM, wrap(async (req, res) => { await q("DELETE FROM hospitals WHERE id=$1", [req.params.id]); res.json({ ok: true }); }));
app.put("/api/admin/treatments/:id", ...ADM, wrap(async (req, res) => {
  if (!(+req.body.base_cost > 0)) return bad(res, "base_cost must be positive");
  const [t] = await q("UPDATE treatments SET base_cost=$1, source=coalesce($2,source) WHERE id=$3 RETURNING *", [+req.body.base_cost, req.body.source || null, req.params.id]);
  t ? res.json(t) : bad(res, "Not found", 404);
}));
app.get("/api/admin/users", ...ADM, wrap(async (_, res) => res.json(await q("SELECT id,email,name,role,created_at FROM users ORDER BY id DESC LIMIT 200"))));

app.use((req, res) => bad(res, "Not found", 404));
app.use((err, req, res, _next) => { console.error(err); bad(res, "Server error", 500); });

const port = process.env.PORT || 5000;
migrate().then(() => { const s = app.listen(port, () => console.log(`Backend running on :${port}`)); require("./lib/voice")(s); require("./lib/reminders").startScheduler(); require("./lib/checkin").startScheduler(); }).catch((e) => { console.error("Startup failed:", e.message); process.exit(1); });
