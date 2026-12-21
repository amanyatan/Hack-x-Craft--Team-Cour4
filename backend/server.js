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
app.use(helmet());
app.use(cors({ origin: (process.env.FRONTEND_URL || "http://localhost:3000").split(",") }));
app.use(express.json({ limit: "1mb" }));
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
app.get("/api/find-doctors", wrap(async (req, res) => {
  const p = req.query;
  let loc;
  if (p.lat != null && p.lng != null && Number.isFinite(+p.lat) && Number.isFinite(+p.lng)) loc = { lat: +p.lat, lng: +p.lng, label: p.place || "your location" };
  else if (p.place) {
    const [c] = await q("SELECT city,avg(lat) lat,avg(lng) lng FROM hospitals WHERE lower(city)=lower($1) GROUP BY city", [p.place.toString().trim()]);
    if (c) loc = { lat: +c.lat, lng: +c.lng, label: c.city };
    else {
      const g = await Promise.race([require("./lib/places").geocode(p.place.toString()).catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
      loc = g ? { lat: g.lat, lng: g.lng, label: g.label } : null;
    }
  }
  const located = !!loc;
  loc ||= DEFAULT_LOC; // mock data works anywhere: fall back to Bhopal when the place cannot be found
  const specialty = mock.SPECIALTIES.includes(p.specialty) ? p.specialty : null;
  const type = mock.FAC_TYPES.includes(p.type) ? p.type : null;
  const doctors = mock.generate({ ...loc, specialty, type, maxKm: p.maxKm, maxFee: p.maxFee, today: p.today === "1", sort: p.sort });
  res.json({ mock: true, location: { ...loc, found: located || !p.place }, count: doctors.length, doctors, analytics: mock.analytics(doctors, loc.lat, loc.lng) });
}));
app.get("/api/find-doctors/options", (_, res) => res.json({ specialties: mock.SPECIALTIES, types: mock.FAC_TYPES }));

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

// ---------- reports ----------
app.post("/api/reports", auth, wrap(async (req, res) => {
  const text = (req.body?.text || "").toString().slice(0, 20000);
  if (text.trim().length < 10) return bad(res, "No readable text found in the report");
  const s = summarize(text);
  const [r] = await q("INSERT INTO reports(user_id,filename,extracted_text,summary) VALUES($1,$2,$3,$4) RETURNING id,created_at", [req.user.id, (req.body.filename || "").toString().slice(0, 200), text, s]);
  res.json({ id: r.id, ...s });
}));
app.get("/api/reports", auth, wrap(async (req, res) => res.json(await q("SELECT id,filename,summary,created_at FROM reports WHERE user_id=$1 ORDER BY id DESC", [req.user.id]))));
app.delete("/api/reports/:id", auth, wrap(async (req, res) => { await q("DELETE FROM reports WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]); res.json({ ok: true }); }));

// ---------- profile (consent-gated) + privacy ----------
app.get("/api/profile", auth, wrap(async (req, res) => res.json((await q("SELECT * FROM profiles WHERE user_id=$1", [req.user.id]))[0] || { consent: false })));
app.put("/api/profile", auth, wrap(async (req, res) => {
  const { age, gender, city, conditions, allergies, consent } = req.body || {};
  if (!consent) {
    await q("DELETE FROM profiles WHERE user_id=$1", [req.user.id]);
    return res.json({ consent: false, note: "Consent not given: health profile data was not stored." });
  }
  const [p] = await q(
    `INSERT INTO profiles(user_id,age,gender,city,conditions,allergies,consent,consent_at) VALUES($1,$2,$3,$4,$5,$6,true,now())
     ON CONFLICT(user_id) DO UPDATE SET age=$2,gender=$3,city=$4,conditions=$5,allergies=$6,consent=true,updated_at=now() RETURNING *`,
    [req.user.id, +age || null, gender || null, city || null, (conditions || "").slice(0, 500), (allergies || "").slice(0, 500)]);
  res.json(p);
}));
app.get("/api/me/export", auth, wrap(async (req, res) => {
  const id = req.user.id;
  res.json({
    user: (await q("SELECT id,email,name,role,created_at FROM users WHERE id=$1", [id]))[0], profile: (await q("SELECT * FROM profiles WHERE user_id=$1", [id]))[0] || null,
    plans: await q("SELECT * FROM plans WHERE user_id=$1", [id]), appointments: await q("SELECT * FROM appointments WHERE user_id=$1", [id]), reports: await q("SELECT * FROM reports WHERE user_id=$1", [id]), chats: await q("SELECT * FROM chat_messages WHERE user_id=$1", [id]),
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
app.get("/api/reminders", auth, wrap(async (req, res) => res.json(await q(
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
migrate().then(() => { const s = app.listen(port, () => console.log(`Backend running on :${port}`)); require("./lib/voice")(s); }).catch((e) => { console.error("Startup failed:", e.message); process.exit(1); });
