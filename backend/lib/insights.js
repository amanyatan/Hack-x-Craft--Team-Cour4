// Hospital outcome statistics + news feed for the Compare feature.
// ALL NUMBERS AND HEADLINES HERE ARE SYNTHETIC DEMO DATA (flagged in the UI). Replace `hospital_stats` with NABH / HMIS / registry data
// and `hospital_news` with a live feed (Google News RSS or NewsAPI query on the hospital name) when real sources are available.
const seed = require("../seed");

const DDL = `
ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS beds_total INT;
ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS beds_by_type JSONB;
CREATE TABLE IF NOT EXISTS hospital_stats (
  hospital_id INT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE, specialty TEXT NOT NULL,
  annual_cases INT, success_rate NUMERIC(4,1), complication_rate NUMERIC(4,1), mortality_rate NUMERIC(4,1), readmission_rate NUMERIC(4,1),
  avg_stay_days NUMERIC(3,1), satisfaction NUMERIC(2,1), cases_30d INT, cases_60d INT, adverse_30d INT, adverse_60d INT, monthly INT[],
  synthetic BOOLEAN DEFAULT true, PRIMARY KEY (hospital_id, specialty));
CREATE TABLE IF NOT EXISTS hospital_news (
  id SERIAL PRIMARY KEY, hospital_id INT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE, title TEXT NOT NULL, summary TEXT,
  source TEXT, sentiment TEXT NOT NULL, published_at TIMESTAMPTZ NOT NULL, url TEXT, is_mock BOOLEAN DEFAULT true);
CREATE INDEX IF NOT EXISTS hospital_news_h ON hospital_news(hospital_id, published_at DESC);`;

// deterministic pseudo-random so the demo data is stable between restarts
const rng = (seedNum) => { let s = (seedNum * 2654435761) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const hash = (str) => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000003, 7);

const SUCCESS_BASE = { corporate: 93, private: 90, government: 86 };
const SPEC_PENALTY = { Oncology: 15, Neurology: 6, Cardiology: 4, Nephrology: 4, "General Surgery": 2 };
const VOLUME = { government: 1500, private: 650, corporate: 900 };
const TIER_VOL = { 1: 1.4, 2: 1, 3: 0.7 };

function statsFor(h, specialty) {
  const r = rng(h.id * 997 + hash(specialty));
  const noisy = (x, w) => x + (r() - 0.5) * w;
  const acc = h.accreditation ? (h.accreditation.includes("JCI") ? 2.5 : 1.5) : 0;
  const success = Math.max(52, Math.min(99, noisy(SUCCESS_BASE[h.type] - (SPEC_PENALTY[specialty] || 0) + acc + (h.rating - 4) * 3, 5)));
  const share = specialty === "Oncology" ? 0.3 : specialty === "General Medicine" ? 1.6 : 0.7 + r() * 0.5;
  const annual = Math.round(noisy(VOLUME[h.type] * TIER_VOL[h.tier] * share * (h.kind === "hospital" ? 1 : 0.5), 0.5 * VOLUME[h.type] * 0.4));
  const month = annual / 12;
  const monthly = Array.from({ length: 6 }, (_, i) => Math.max(1, Math.round(month * (0.85 + i * 0.03 + r() * 0.2))));
  const c30 = monthly[5], c60 = monthly[5] + monthly[4];
  const failRate = (100 - success) / 100;
  return {
    annual_cases: Math.max(20, annual), success_rate: +success.toFixed(1),
    complication_rate: +Math.max(0.5, noisy(failRate * 60 + 1, 2)).toFixed(1), mortality_rate: +Math.max(0.1, noisy(failRate * 18, 1)).toFixed(1),
    readmission_rate: +Math.max(1, noisy(failRate * 45 + 2, 3)).toFixed(1), avg_stay_days: +Math.max(1, noisy(3 + (SPEC_PENALTY[specialty] || 0) / 3, 2)).toFixed(1),
    satisfaction: +Math.min(5, Math.max(2.8, noisy(+h.rating, 0.4))).toFixed(1),
    cases_30d: c30, cases_60d: c60, adverse_30d: Math.round(c30 * failRate * (0.7 + r() * 0.6)), adverse_60d: Math.round(c60 * failRate * (0.7 + r() * 0.6)), monthly,
  };
}

const POS = [
  ["{h} installs a new {eq}", "The hospital said the {eq} will cut waiting time for patients in the region."],
  ["{h} renews its quality accreditation", "An audit team reviewed infection control, patient safety and record keeping."],
  ["{h} runs free health screening camp", "Over several hundred people were screened and referred for follow-up care."],
  ["Doctors at {h} complete a complex surgery successfully", "The patient is reported stable and recovering after the procedure."],
  ["{h} launches cashless treatment for more insurance schemes", "Patients can now use more government and private schemes without paying upfront."],
];
const NEG = [
  ["Health department seeks report from {h} after patient complaint", "Officials asked the hospital to explain the treatment and billing in the complaint."],
  ["{h} faces staff shortage in specialist wards", "Patients reported longer waits for consultations during the past weeks."],
  ["Billing dispute reported at {h}", "A family alleged charges beyond the estimate given at admission; the hospital is reviewing the claim."],
  ["Equipment downtime reported at {h}", "A diagnostic machine was out of service for several days; patients were referred elsewhere."],
];
const NEU = [
  ["{h} extends OPD hours", "Evening consultations are now available on weekdays."],
  ["{h} announces new visiting specialists", "Specialists will visit twice a week."],
];
const EQ = ["linear accelerator (radiotherapy)", "PET-CT scanner", "robotic surgery system", "3 Tesla MRI", "digital cath lab"];
const SRC = ["Local news desk (demo)", "City Health Bulletin (demo)", "Metro Daily (demo)"];

function newsFor(h) {
  const r = rng(h.id * 31 + 5);
  const out = [], count = 2 + Math.floor(r() * 3);
  const negP = Math.min(0.6, Math.max(0.1, (4.6 - h.rating) * 0.45 + (h.type === "government" ? 0.1 : 0)));
  for (let i = 0; i < count; i++) {
    const roll = r(), pool = roll < negP ? NEG : roll < negP + 0.12 ? NEU : POS;
    const sentiment = pool === NEG ? "negative" : pool === NEU ? "neutral" : "positive";
    const [t, s] = pool[Math.floor(r() * pool.length)], eq = EQ[Math.floor(r() * EQ.length)];
    const fill = (x) => x.replace("{h}", h.name.replace(" (demo)", "")).replace(/\{eq\}/g, eq);
    out.push({ hospital_id: h.id, title: fill(t), summary: fill(s), source: SRC[Math.floor(r() * SRC.length)], sentiment, days: Math.floor(r() * 85) + 1 });
  }
  return out;
}

module.exports = async function ensureInsights(pool) {
  await pool.query(DDL);

  // Oncology: treatments, specialty on larger hospitals, one oncologist each
  for (const [slug, name, specialty, category, base, stay, comp, symptoms] of seed.ONCOLOGY)
    await pool.query("INSERT INTO treatments(slug,name,specialty,category,base_cost,stay_days,components,symptoms) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING",
      [slug, name, specialty, category, base, stay, JSON.stringify(seed.COMP[comp]), symptoms]);
  for (const [slug, name, specialty, category, base, stay, comp, symptoms] of seed.EXTRA_TESTS)
    await pool.query("INSERT INTO treatments(slug,name,specialty,category,base_cost,stay_days,components,symptoms) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING",
      [slug, name, specialty, category, base, stay, JSON.stringify(seed.COMP[comp]), symptoms]);
  await pool.query(`UPDATE hospitals SET specialties = array_append(specialties,'Oncology'), services = array_append(services,'Cancer care')
    WHERE kind='hospital' AND name NOT LIKE '%District Government%' AND NOT ('Oncology' = ANY(specialties))`);
  await pool.query(`INSERT INTO doctors(hospital_id,name,specialty,experience_years,fee,languages)
    SELECT h.id, 'Dr. ' || (ARRAY['Rakesh','Anita','Farhan','Sneha','Kiran'])[1 + h.id % 5] || ' ' || (ARRAY['Menon','Joshi','Bansal','Nair','Rao'])[1 + h.id % 5] || ' (demo)',
      'Oncology', 8 + h.id % 18, CASE h.type WHEN 'government' THEN 100 WHEN 'private' THEN 800 ELSE 1200 END, ARRAY['English','Hindi']
    FROM hospitals h WHERE 'Oncology' = ANY(h.specialties)
      AND NOT EXISTS (SELECT 1 FROM doctors d WHERE d.hospital_id = h.id AND d.specialty = 'Oncology')`);

  // extra cities (e.g. Bhopal)
  let n = (await pool.query("SELECT count(*)::int n FROM hospitals")).rows[0].n;
  for (const c of seed.EXTRA_CITIES) {
    if ((await pool.query("SELECT 1 FROM hospitals WHERE city=$1 LIMIT 1", [c[0]])).rowCount) continue;
    n = await seed.addCity(pool, c, n);
  }

  // repair rows written before the rating was parsed as a number
  await pool.query(`UPDATE hospital_stats s SET satisfaction = LEAST(5, GREATEST(2.8, round((h.rating + ((s.hospital_id*7 + length(s.specialty)) % 9 - 4)*0.1)::numeric,1)))
    FROM hospitals h WHERE h.id = s.hospital_id AND s.satisfaction IS NULL`);

  // beds per hospital (one batched UPDATE: single round trips are slow on a remote database)
  const hs = (await pool.query("SELECT * FROM hospitals")).rows;
  const beds = hs.filter((x) => !x.beds_total).map((h) => {
    const r = rng(h.id * 13), size = h.kind !== "hospital" ? 10 : { government: 350, private: 140, corporate: 260 }[h.type] * (0.7 + r() * 0.6);
    const total = Math.round(size), icu = h.services.includes("ICU") ? Math.round(total * 0.1) : 0;
    const by = { semi: Math.round(total * 0.25), private: Math.round(total * 0.2), icu }; by.general = Math.max(0, total - by.semi - by.private - icu);
    const free = (x) => Math.round(x * (0.08 + r() * 0.3));
    return { id: h.id, total, by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { total: v, free: free(v) }])) };
  });
  if (beds.length) await pool.query("UPDATE hospitals h SET beds_total=b.total, beds_by_type=b.by FROM jsonb_to_recordset($1::jsonb) AS b(id int, total int, by jsonb) WHERE h.id=b.id", [JSON.stringify(beds)]);

  // outcome stats for every hospital x specialty that is missing, and news for hospitals with none
  const have = new Set((await pool.query("SELECT hospital_id||'|'||specialty k FROM hospital_stats")).rows.map((x) => x.k));
  const stats = [];
  for (const h of hs) for (const sp of h.specialties) if (!have.has(`${h.id}|${sp}`)) stats.push({ hospital_id: h.id, specialty: sp, ...statsFor(h, sp) });
  if (stats.length) await pool.query(`INSERT INTO hospital_stats(hospital_id,specialty,annual_cases,success_rate,complication_rate,mortality_rate,readmission_rate,avg_stay_days,satisfaction,cases_30d,cases_60d,adverse_30d,adverse_60d,monthly)
    SELECT hospital_id,specialty,annual_cases,success_rate,complication_rate,mortality_rate,readmission_rate,avg_stay_days,satisfaction,cases_30d,cases_60d,adverse_30d,adverse_60d,ARRAY(SELECT jsonb_array_elements_text(monthly))::int[]
    FROM jsonb_to_recordset($1::jsonb) AS x(hospital_id int,specialty text,annual_cases int,success_rate numeric,complication_rate numeric,mortality_rate numeric,readmission_rate numeric,avg_stay_days numeric,satisfaction numeric,cases_30d int,cases_60d int,adverse_30d int,adverse_60d int,monthly jsonb)
    ON CONFLICT DO NOTHING`, [JSON.stringify(stats)]);
  const hasNews = new Set((await pool.query("SELECT DISTINCT hospital_id FROM hospital_news")).rows.map((x) => x.hospital_id));
  const news = hs.filter((x) => !hasNews.has(x.id) && x.kind !== "diagnostic").flatMap(newsFor);
  if (news.length) await pool.query(`INSERT INTO hospital_news(hospital_id,title,summary,source,sentiment,published_at)
    SELECT hospital_id,title,summary,source,sentiment, now() - (days || ' days')::interval FROM jsonb_to_recordset($1::jsonb) AS x(hospital_id int,title text,summary text,source text,sentiment text,days int)`, [JSON.stringify(news)]);
};
