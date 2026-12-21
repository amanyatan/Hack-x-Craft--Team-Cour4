-- Past reports, saved comparisons and voice conversations, per user.
-- Safe to run more than once. The backend also applies this file at start-up (db.js migrate()), so Neon gets it on the next restart.

-- the original upload is kept with the report so the past-reports page can show it again
ALTER TABLE reports ADD COLUMN IF NOT EXISTS file_data BYTEA;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS file_mime TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS language TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
CREATE INDEX IF NOT EXISTS reports_user_date_idx ON reports (user_id, report_date DESC, id DESC);

-- every "compare with an older report" result
CREATE TABLE IF NOT EXISTS report_comparisons (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  newer_id INT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  older_id INT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'en',
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, newer_id, older_id, language));

-- every voice call (report explanation or Ask AI) with its text transcript
CREATE TABLE IF NOT EXISTS voice_sessions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'ask',               -- 'ask' (Ask AI) or 'report'
  report_id INT REFERENCES reports(id) ON DELETE SET NULL,
  compare_id INT REFERENCES reports(id) ON DELETE SET NULL,
  language TEXT, guide TEXT,
  transcript JSONB NOT NULL DEFAULT '[]',
  started_at TIMESTAMPTZ DEFAULT now(), ended_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS voice_sessions_user_idx ON voice_sessions (user_id, started_at DESC);
