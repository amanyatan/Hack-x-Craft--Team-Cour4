require("dotenv").config();
const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing. Copy backend/.env.example to backend/.env and paste your Neon connection string.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: +process.env.PG_POOL_MAX || 10,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
});

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  password_hash TEXT, google_id TEXT UNIQUE, role TEXT NOT NULL DEFAULT 'patient',
  created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS profiles (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age INT, gender TEXT, city TEXT, conditions TEXT, allergies TEXT,
  consent BOOLEAN NOT NULL DEFAULT false, consent_at TIMESTAMPTZ, updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS hospitals (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'hospital', city TEXT NOT NULL, state TEXT,
  tier INT NOT NULL, type TEXT NOT NULL, lat DOUBLE PRECISION, lng DOUBLE PRECISION,
  specialties TEXT[] NOT NULL DEFAULT '{}', services TEXT[] NOT NULL DEFAULT '{}',
  rating NUMERIC(2,1), accreditation TEXT, phone TEXT, address TEXT,
  emergency BOOLEAN DEFAULT false, beds_available INT, verified BOOLEAN DEFAULT false, source TEXT DEFAULT 'synthetic demo');
CREATE TABLE IF NOT EXISTS doctors (
  id SERIAL PRIMARY KEY, hospital_id INT REFERENCES hospitals(id) ON DELETE CASCADE,
  name TEXT NOT NULL, specialty TEXT NOT NULL, experience_years INT, fee INT, languages TEXT[] DEFAULT '{}');
CREATE TABLE IF NOT EXISTS treatments (
  id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, specialty TEXT NOT NULL,
  category TEXT NOT NULL, base_cost INT NOT NULL, stay_days INT DEFAULT 0,
  components JSONB NOT NULL, symptoms TEXT[] DEFAULT '{}', source TEXT DEFAULT 'synthetic baseline');
CREATE TABLE IF NOT EXISTS bill_reports (
  id SERIAL PRIMARY KEY, treatment_id INT REFERENCES treatments(id) ON DELETE CASCADE, user_id INT,
  tier INT, hospital_type TEXT, amount INT NOT NULL, synthetic BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS plans (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL,
  treatment_id INT REFERENCES treatments(id), hospital_id INT REFERENCES hospitals(id),
  budget INT DEFAULT 0, status TEXT DEFAULT 'active', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS plan_items (
  id SERIAL PRIMARY KEY, plan_id INT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, due_at TIMESTAMPTZ, amount INT DEFAULT 0, done BOOLEAN DEFAULT false);
CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL, content TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clinic_name TEXT NOT NULL, specialty TEXT, concern TEXT, phone TEXT, address TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION,
  scheduled_at TIMESTAMPTZ NOT NULL, patient_name TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'requested', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, spent_on DATE NOT NULL, category TEXT NOT NULL,
  title TEXT NOT NULL, hospital TEXT, amount INT NOT NULL, note TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS expenses_user_date ON expenses(user_id, spent_on);
CREATE TABLE IF NOT EXISTS monthly_budgets (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, month TEXT NOT NULL, amount INT NOT NULL, PRIMARY KEY (user_id, month));
CREATE TABLE IF NOT EXISTS test_plans (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, treatment_id INT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  times_per_month INT NOT NULL DEFAULT 1, PRIMARY KEY (user_id, treatment_id));
CREATE TABLE IF NOT EXISTS med_reminders (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, phone TEXT NOT NULL, language TEXT NOT NULL DEFAULT 'hi',
  times TEXT[] NOT NULL DEFAULT '{}', enabled BOOLEAN NOT NULL DEFAULT false, consent_at TIMESTAMPTZ, updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS reminder_calls (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, slot_date DATE NOT NULL, slot_time TEXT NOT NULL,
  status TEXT NOT NULL, attempt_id TEXT, error TEXT, created_at TIMESTAMPTZ DEFAULT now(), UNIQUE (user_id, slot_date, slot_time));
CREATE TABLE IF NOT EXISTS voice_agents (
  language TEXT PRIMARY KEY, app_id TEXT NOT NULL, app_version INT NOT NULL, updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT, extracted_text TEXT, summary JSONB, created_at TIMESTAMPTZ DEFAULT now());
ALTER TABLE reports ADD COLUMN IF NOT EXISTS report_date DATE;
`;

async function migrate() {
  await pool.query(SCHEMA);
  // later schema changes live as plain SQL files in backend/sql (also runnable by hand on Neon)
  for (const f of require("fs").readdirSync(require("path").join(__dirname, "sql")).filter((n) => n.endsWith(".sql")).sort()) await pool.query(require("fs").readFileSync(require("path").join(__dirname, "sql", f), "utf8"));
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM treatments");
  if (rows[0].n === 0) await require("./seed")(pool);
  await require("./lib/insights")(pool); // idempotent: oncology data, extra cities, hospital stats and news
}

module.exports = { pool, migrate, q: (t, p) => pool.query(t, p).then((r) => r.rows) };
