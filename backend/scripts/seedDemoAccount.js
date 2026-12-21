// Fills ONE existing account with realistic sample data so every page and chart has something to show (for demos and screen recordings).
// Usage: node scripts/seedDemoAccount.js <email> [--reset]
//   Without --reset it refuses to touch an account that already has expenses, appointments, plans or reports.
//   With --reset it first clears this account's expenses, appointments, plans, test plan, reports (and their comparisons and saved voice
//   conversations), profile and past reminder-call history, then fills them again. It never changes the reminder settings, never turns on
//   reminder or check-in calls, and never places a call: the history rows it adds are in the past.
require("dotenv").config();
const { pool, q, migrate } = require("../db");
const RAI = require("../lib/reportAI");

const email = process.argv[2], reset = process.argv.includes("--reset");
if (!email || email.startsWith("--")) { console.error("Usage: node scripts/seedDemoAccount.js <email> [--reset]"); process.exit(1); }

const IST = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d); // YYYY-MM-DD
const today = new Date(`${IST()}T00:00:00+05:30`);
const dayOffset = (n) => new Date(today.getTime() + n * 864e5);
const iso = (d) => IST(d);
const monthKey = (d) => iso(d).slice(0, 7);
const monthStart = (back) => { const [y, m] = iso(today).split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 - back, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };

// ---- expenses: six months, with one month over budget ----
const H = { gov: "Bhopal Medical College Hospital", city: "Bhopal City Care Multispeciality Hospital", lab: "Bhopal Lifeline Diagnostics Centre", heart: "Bhopal Sunrise Heart & Neuro Institute", clinic: "Bhopal Community Health Clinic" };
const EXP = [ // [months back, day, category, title, hospital, amount, note]
  [5, 4, "consultation", "General physician consultation", H.city, 600], [5, 6, "test", "HbA1c and fasting glucose", H.lab, 850], [5, 6, "test", "Complete blood count", H.lab, 450],
  [5, 8, "medicine", "Diabetes medicines, one month", H.clinic, 1650], [5, 9, "medicine", "Blood pressure medicines", H.clinic, 480], [5, 15, "other", "Glucometer strips", null, 700],
  [4, 3, "consultation", "Cardiologist consultation", H.heart, 1200], [4, 3, "test", "ECG", H.heart, 400], [4, 5, "test", "Lipid profile", H.lab, 700], [4, 10, "medicine", "Monthly medicines", H.clinic, 2100],
  [4, 14, "treatment", "Physiotherapy sessions (5)", H.city, 3000], [4, 22, "room", "Day-care stay for fever and dehydration", H.heart, 6500, "One night, semi-private room"],
  [3, 5, "consultation", "General physician consultation", H.city, 600], [3, 7, "test", "Thyroid profile", H.lab, 650], [3, 11, "medicine", "Monthly medicines", H.clinic, 1800],
  [3, 16, "test", "Vitamin D", H.lab, 900], [3, 24, "consultation", "Skin specialist consultation", H.city, 500],
  [2, 4, "consultation", "General physician consultation", H.city, 600], [2, 6, "test", "Kidney function test", H.lab, 800], [2, 6, "test", "Liver function test", H.lab, 750],
  [2, 10, "medicine", "Monthly medicines", H.clinic, 1950], [2, 19, "operation", "Minor day-care procedure", H.city, 5500, "Local anaesthesia, home the same day"], [2, 27, "other", "Home blood pressure monitor", null, 1800],
  [1, 3, "consultation", "Endocrinologist consultation", H.city, 1000], [1, 5, "test", "HbA1c and fasting glucose", H.lab, 850], [1, 9, "medicine", "Monthly medicines", H.clinic, 2000],
  [1, 14, "test", "Ultrasound abdomen", H.lab, 1100], [1, 18, "other", "Compression stockings", null, 650], [1, 24, "medicine", "Blood pressure medicines", H.clinic, 520],
  [0, 3, "consultation", "General physician consultation", H.city, 600], [0, 9, "test", "Complete blood count and lipid profile", H.lab, 1150], [0, 12, "medicine", "Monthly medicines", H.clinic, 2100],
  [0, 15, "test", "X-ray, single view", H.gov, 350], [0, 18, "consultation", "Eye check-up", H.clinic, 700], [0, 19, "medicine", "Blood pressure medicines", H.clinic, 480],
];
const BUDGET = { 5: 6000, 4: 8000, 3: 6000, 2: 12000, 1: 7000, 0: 7000 };

// ---- three lab reports that show a person getting better ----
const T = [ // [name, unit, ref_low, ref_high, [oldest, middle, newest]]
  ["Hemoglobin", "g/dL", 13, 17, [11.4, 12.6, 13.8]], ["HbA1c", "%", 4, 5.6, [8.2, 7.3, 6.5]], ["Fasting Glucose", "mg/dL", 70, 100, [172, 138, 112]],
  ["Total Cholesterol", "mg/dL", null, 200, [242, 216, 194]], ["LDL Cholesterol", "mg/dL", null, 100, [162, 134, 108]], ["HDL Cholesterol", "mg/dL", 40, null, [36, 41, 46]],
  ["Triglycerides", "mg/dL", null, 150, [214, 176, 142]], ["Vitamin D (25-OH)", "ng/mL", 30, 100, [14, 23, 33]], ["Vitamin B12", "pg/mL", 200, 900, [168, 255, 410]],
  ["TSH", "uIU/mL", 0.4, 4, [3.4, 2.9, 2.5]], ["Creatinine", "mg/dL", 0.7, 1.3, [1.0, 1.0, 0.9]],
];
const mkTests = (i) => T.map(([name, unit, lo, hi, v]) => { const t = { key: RAI.cleanKey(name), name, value: v[i], unit, ref_low: lo, ref_high: hi }; t.status = RAI.statusOf(t); return t; });
const META = { report_type: "Full body health check", lab: "Bhopal Lifeline Diagnostics Centre", patient_name: "AY", age: "34", sex: "", doctor: "Dr. Meera Joshi", report_date: "" };
const NARR = [
  { headline: "Several values need attention, mainly blood sugar and cholesterol.", overview: "Your blood sugar is high (HbA1c 8.2%), your cholesterol and triglycerides are above the usual range, and your hemoglobin, vitamin D and vitamin B12 are low. This is a good time to see your doctor and make a plan.",
    issues: [{ title: "Blood sugar is high", explanation: "HbA1c 8.2% and fasting glucose 172 mg/dL show sugar has been running high for the past few months.", severity: "important" }, { title: "Cholesterol and triglycerides are high", explanation: "LDL 162 and triglycerides 214 are above the usual range, and HDL (the good cholesterol) is low.", severity: "moderate" }, { title: "Low hemoglobin", explanation: "Hemoglobin 11.4 g/dL is below the usual range, which can make a person feel tired.", severity: "moderate" }, { title: "Low vitamin D and B12", explanation: "Both are below the usual range. They are common and your doctor can advise what to do.", severity: "mild" }],
    normal_findings: ["Thyroid (TSH) is normal", "Kidney function (creatinine) is normal"], what_it_may_suggest: "The pattern may be linked to blood sugar that is not well controlled. Only a doctor can confirm this.",
    lifestyle: ["Walk for 30 minutes most days", "Choose whole grains and more vegetables, and cut sweets and fried food", "Drink enough water and sleep 7 to 8 hours"], questions_for_doctor: ["Is my diabetes treatment right for me?", "Do I need tests for anaemia?", "How often should I repeat these tests?"],
    see_doctor_soon: "Please show this report to your doctor within the next week.", medicines_note: "Take medicines only as your doctor prescribed." },
  { headline: "Good progress: sugar and cholesterol are coming down.", overview: "Your HbA1c fell from 8.2% to 7.3% and your cholesterol is lower. Hemoglobin, vitamin D and B12 are rising. Some values are still outside the usual range, so keep going.",
    issues: [{ title: "Blood sugar is still a little high", explanation: "HbA1c 7.3% and fasting glucose 138 mg/dL are better than before but not yet in the usual range.", severity: "moderate" }, { title: "LDL cholesterol is still high", explanation: "LDL 134 mg/dL is lower than last time but above the usual range.", severity: "mild" }, { title: "Vitamin D is still low", explanation: "Vitamin D 23 ng/mL is improving but below the usual range.", severity: "mild" }],
    normal_findings: ["Triglycerides are now close to normal", "Thyroid and kidney values are normal", "Vitamin B12 is back in range"], what_it_may_suggest: "The numbers suggest your current routine is helping.",
    lifestyle: ["Keep up the daily walk", "Keep meals regular and light at night"], questions_for_doctor: ["Can I aim for an HbA1c below 7%?", "Do I still need vitamin D support?"], see_doctor_soon: "", medicines_note: "Take medicines only as your doctor prescribed." },
  { headline: "Most of your values are now in a healthy range.", overview: "Your HbA1c is down to 6.5% and your hemoglobin, vitamin D and B12 are all in the usual range. Only a few values are slightly above normal. Keep following your doctor's advice.",
    issues: [{ title: "Blood sugar is slightly above the usual range", explanation: "HbA1c 6.5% and fasting glucose 112 mg/dL are close to the target your doctor may set.", severity: "mild" }, { title: "LDL cholesterol is a little high", explanation: "LDL 108 mg/dL is just above the usual 100.", severity: "mild" }],
    normal_findings: ["Hemoglobin, vitamin D and B12 are in range", "HDL (good cholesterol) is in range", "Triglycerides, thyroid and kidney values are normal"], what_it_may_suggest: "This looks like steady improvement. A doctor can tell you what targets are right for you.",
    lifestyle: ["Keep your walking routine", "Limit sweets and fried food", "Repeat the HbA1c test in three months"], questions_for_doctor: ["What HbA1c and LDL targets are right for me?", "How often should I check these tests now?"], see_doctor_soon: "", medicines_note: "Take medicines only as your doctor prescribed." },
];
const NARR_HI = { headline: "आपके ज़्यादातर मान अब सामान्य सीमा में हैं।", overview: "आपका HbA1c घटकर 6.5% हो गया है और हीमोग्लोबिन, विटामिन D और B12 सामान्य सीमा में हैं। कुछ मान अभी थोड़े ऊपर हैं। अपने डॉक्टर की सलाह मानते रहिए।",
  issues: [{ title: "ब्लड शुगर थोड़ी ऊपर है", explanation: "HbA1c 6.5% और फास्टिंग ग्लूकोज़ 112 mg/dL लक्ष्य के काफ़ी पास हैं।", severity: "mild" }, { title: "LDL कोलेस्ट्रॉल थोड़ा ज़्यादा है", explanation: "LDL 108 mg/dL सामान्य सीमा 100 से थोड़ा ऊपर है।", severity: "mild" }],
  normal_findings: ["हीमोग्लोबिन, विटामिन D और B12 सामान्य हैं", "HDL (अच्छा कोलेस्ट्रॉल) सामान्य है", "ट्राइग्लिसराइड, थायरॉइड और किडनी के मान सामान्य हैं"], what_it_may_suggest: "यह लगातार सुधार जैसा दिखता है। आपके लिए सही लक्ष्य डॉक्टर बता सकते हैं।",
  lifestyle: ["रोज़ की सैर जारी रखिए", "मिठाई और तली चीज़ें कम खाइए", "तीन महीने बाद HbA1c दोबारा करवाइए"], questions_for_doctor: ["मेरे लिए HbA1c और LDL का सही लक्ष्य क्या है?", "अब ये जाँचें कितने समय पर करवानी चाहिए?"], see_doctor_soon: "", medicines_note: "दवाइयाँ केवल डॉक्टर के बताए अनुसार ही लीजिए।" };
const CMP_NARR = [
  { headline: "Most of your values moved the right way since July.", improvements: ["HbA1c fell from 8.2% to 7.3%", "LDL cholesterol dropped from 162 to 134", "Hemoglobin and vitamin D are rising"], concerns: ["Blood sugar is still above the usual range", "Vitamin D is still low"], unchanged: ["Kidney function (creatinine) is steady"], advice: ["Keep the same routine and repeat the HbA1c in three months", "Show this comparison to your doctor"] },
  { headline: "Another good step: your latest report is the best of the three.", improvements: ["HbA1c fell from 7.3% to 6.5%", "Hemoglobin, vitamin D and B12 are now in range", "Triglycerides are back to normal"], concerns: ["LDL cholesterol is just above the usual range"], unchanged: ["Thyroid and kidney values are steady"], advice: ["Keep walking daily and watch sweets and fried food", "Ask your doctor what targets are right for you"] },
];
const T0 = [dayOffset(-166), dayOffset(-80), dayOffset(-11)]; // report dates

(async () => {
  await migrate();
  const [u] = await q("SELECT id,name FROM users WHERE lower(email)=lower($1)", [email]);
  if (!u) { console.error("No account with that email."); process.exit(1); }
  const uid = u.id;
  const have = {}; for (const t of ["expenses", "appointments", "plans", "reports"]) have[t] = (await q(`SELECT count(*)::int n FROM ${t} WHERE user_id=$1`, [uid]))[0].n;
  if (Object.values(have).some(Boolean) && !reset) { console.error(`This account already has data (${JSON.stringify(have)}). Run again with --reset to replace it.`); process.exit(1); }
  console.log(`Seeding "${u.name}" (id ${uid})${reset ? " with --reset" : ""}`);
  if (reset) {
    for (const t of ["voice_sessions", "report_comparisons", "reports", "expenses", "appointments", "plans", "test_plans", "profiles"]) await q(`DELETE FROM ${t} WHERE user_id=$1`, [uid]);
    await q("DELETE FROM reminder_calls WHERE user_id=$1 AND slot_date < $2", [uid, iso(today)]);
  }

  // profile
  await q(`INSERT INTO profiles(user_id,age,city,conditions,allergies,consent,consent_at,latitude,longitude,location_label,location_at) VALUES($1,34,'Bhopal','Diabetes, High blood pressure','Penicillin',true,now(),23.2599,77.4126,'Ibrahimpura, Bhopal, Madhya Pradesh',now())
    ON CONFLICT (user_id) DO UPDATE SET age=34,city='Bhopal',conditions='Diabetes, High blood pressure',allergies='Penicillin',consent=true,latitude=23.2599,longitude=77.4126,location_label='Ibrahimpura, Bhopal, Madhya Pradesh',updated_at=now()`, [uid]);

  // expenses and budgets
  let n = 0;
  for (const [back, day, category, title, hospital, amount, note] of EXP) {
    const ym = monthStart(back), d = `${ym}-${String(day).padStart(2, "0")}`;
    if (d > iso(today)) continue;
    await q("INSERT INTO expenses(user_id,spent_on,category,title,hospital,amount,note) VALUES($1,$2,$3,$4,$5,$6,$7)", [uid, d, category, title, hospital, amount, note || null]); n++;
  }
  for (const [back, amount] of Object.entries(BUDGET)) await q("INSERT INTO monthly_budgets(user_id,month,amount) VALUES($1,$2,$3) ON CONFLICT (user_id,month) DO UPDATE SET amount=$3", [uid, monthStart(+back), amount]);
  console.log(`expenses: ${n}, budgets: ${Object.keys(BUDGET).length}`);

  // appointments: a few done, a few coming up
  const at = (days, h, m = 0) => new Date(dayOffset(days).getTime() + (h * 60 + m) * 60000);
  const APPT = [
    [-60, 10, 30, H.city, "General Medicine", "Diabetes review", "completed"], [-34, 17, 0, H.city, "Endocrinology", "Sugar follow-up", "completed"], [-9, 11, 0, H.heart, "Cardiology", "Blood pressure check", "completed"], [-20, 9, 30, H.clinic, "Dermatology", "Skin allergy", "cancelled"],
    [2, 10, 30, H.city, "General Medicine", "Monthly check-up and reports", "confirmed"], [9, 16, 0, H.city, "Endocrinology", "Diabetes review", "confirmed"], [16, 11, 30, H.clinic, "Ophthalmology", "Yearly eye check", "requested"],
  ];
  for (const [d, h, m, clinic, spec, concern, status] of APPT) await q("INSERT INTO appointments(user_id,clinic_name,specialty,concern,phone,address,lat,lng,scheduled_at,patient_name,note,status) VALUES($1,$2,$3,$4,NULL,'Bhopal (demo address)',23.2599,77.4126,$5,$6,$7,$8)", [uid, clinic, spec, concern, at(d, h, m), u.name, "Bring the last report", status]);
  console.log(`appointments: ${APPT.length}`);

  // care plans
  const plan = async (title, tid, hid, budget, items) => { const [p] = await q("INSERT INTO plans(user_id,title,treatment_id,hospital_id,budget) VALUES($1,$2,$3,$4,$5) RETURNING id", [uid, title, tid, hid, budget]); for (const [kind, t, d, amt, done] of items) await q("INSERT INTO plan_items(plan_id,kind,title,due_at,amount,done) VALUES($1,$2,$3,$4,$5,$6)", [p.id, kind, t, d == null ? null : at(d, 10), amt, done]); };
  await plan("Diabetes care, next six months", 14, 75, 24000, [
    ["consultation", "Endocrinologist visit", 9, 1000, false], ["test", "HbA1c and fasting glucose", 40, 850, false], ["test", "Lipid profile", 40, 700, false], ["test", "Vitamin D and B12", 70, 1300, false],
    ["expense", "Medicines, October", -62, 1950, true], ["expense", "Medicines, November", -31, 2000, true], ["expense", "Medicines, December", -9, 2100, true], ["expense", "Endocrinologist visit", -34, 1000, true]]);
  await plan("Yearly health check-up", 4, 77, 5000, [
    ["test", "Complete blood count", 20, 450, false], ["test", "Kidney and liver function", 20, 1550, false], ["consultation", "Doctor review of results", 22, 600, false], ["expense", "Last year's check-up", -340, 3800, true]]);
  console.log("care plans: 2");

  // lab tests plan
  for (const [tid, times] of [[5, 1], [6, 1], [73, 1], [76, 1], [4, 1]]) await q("INSERT INTO test_plans(user_id,treatment_id,times_per_month) VALUES($1,$2,$3) ON CONFLICT (user_id,treatment_id) DO UPDATE SET times_per_month=$3", [uid, tid, times]);

  // reports, comparisons, saved voice conversations
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const date = iso(T0[i]), meta = { ...META, report_date: date }, tests = mkTests(i), narrative = { en: NARR[i], ...(i === 2 ? { hi: NARR_HI } : {}) };
    const [r] = await q("INSERT INTO reports(user_id,filename,summary,report_date,language) VALUES($1,$2,$3,$4,'en') RETURNING id", [uid, `Health check ${date}.pdf`, { meta, tests, medicines_listed: [], narrative, ai: true }, date]);
    ids.push({ id: r.id, date, meta, tests, filename: `Health check ${date}.pdf` });
  }
  const cmp = async (newer, older, narrative) => { const d = RAI.diff({ tests: newer.tests }, { tests: older.tests });
    const out = { language: "en", older: { id: older.id, date: older.date, filename: older.filename }, newer: { id: newer.id, date: newer.date, filename: newer.filename }, ...d, narrative, disclaimer: RAI.DISCLAIMER };
    await q("INSERT INTO report_comparisons(user_id,newer_id,older_id,language,result) VALUES($1,$2,$3,'en',$4) ON CONFLICT (user_id,newer_id,older_id,language) DO UPDATE SET result=$4", [uid, newer.id, older.id, out]); };
  await cmp(ids[1], ids[0], CMP_NARR[0]); await cmp(ids[2], ids[1], CMP_NARR[1]);
  const ago = (d) => new Date(Date.now() - d * 864e5);
  const talk = [
    ["ai", "Hello, I am Asha. Looking at your report from 10 December, the overall picture is good. Your HbA1c has come down to 6.5."], ["you", "Is that normal now?"], ["ai", "It is just a little above the usual range, but much better than July, when it was 8.2. Your hemoglobin, vitamin D and B12 are now in range."],
    ["you", "What should I ask my doctor?"], ["ai", "You could ask what HbA1c and LDL targets are right for you, and how often to repeat these tests. I cannot diagnose or suggest medicines, so your doctor is the right person for that."]];
  await q("INSERT INTO voice_sessions(user_id,kind,report_id,compare_id,language,guide,transcript,started_at,ended_at) VALUES($1,'report',$2,$3,'en','Asha',$4,$5,$6)", [uid, ids[2].id, ids[1].id, JSON.stringify(talk.map(([who, text]) => ({ who, text }))), ago(3), new Date(ago(3).getTime() + 150000)]);
  const ask = [["ai", "Namaste, main Asha hoon. Bataiye, kya madad kar sakti hoon?"], ["you", "Mujhe sugar ke liye endocrinologist dikhana hai, paas mein koi batao."], ["ai", "Haan, bilkul. Main abhi aapke liye Bhopal mein dhoondh rahi hoon. Sabse paas Bhopal City Care, kareeb ek kilometre door hai. Screen par poori list hai."]];
  await q("INSERT INTO voice_sessions(user_id,kind,language,guide,transcript,started_at,ended_at) VALUES($1,'ask','hi','Asha',$2,$3,$4)", [uid, JSON.stringify(ask.map(([who, text]) => ({ who, text }))), ago(8), new Date(ago(8).getTime() + 90000)]);
  console.log("reports: 3, comparisons: 2, saved conversations: 2");

  // reminder-call history for the last 14 days (all in the past); the reminder settings themselves are left as they are
  const [rem] = await q("SELECT times FROM med_reminders WHERE user_id=$1", [uid]);
  if (rem?.times?.length) {
    await q("UPDATE med_reminders SET updated_at = $2 WHERE user_id=$1 AND updated_at > $2", [uid, ago(15)]);
    let c = 0;
    for (let d = 14; d >= 1; d--) for (const [i, slot] of rem.times.entries()) {
      const status = (d * 7 + i * 3) % 19 === 0 ? "failed" : "placed";
      await q("INSERT INTO reminder_calls(user_id,slot_date,slot_time,status,error) VALUES($1,$2,$3,$4,$5) ON CONFLICT (user_id,slot_date,slot_time) DO NOTHING", [uid, iso(dayOffset(-d)), slot, status, status === "failed" ? "Phone was switched off" : null]); c++;
    }
    console.log(`reminder call history: ${c} past calls`);
  } else console.log("no reminder times saved: skipped the reminder history");
  console.log("Done. Open the dashboard and refresh.");
})().catch((e) => { console.error("Seed failed:", e.message); process.exitCode = 1; }).finally(() => pool.end());
