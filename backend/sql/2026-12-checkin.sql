-- Safety check-in calls: a voice agent phones the user every 12 or 24 hours; after 3 unanswered tries it phones the emergency contact.
-- Safe to run more than once. Applied at start-up by db.js migrate() (also runnable by hand on Neon).

CREATE TABLE IF NOT EXISTS checkin_settings (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  phone TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'hi',
  interval_hours INT NOT NULL DEFAULT 24 CHECK (interval_hours IN (12, 24)),
  first_time TEXT NOT NULL DEFAULT '09:00',
  contact_name TEXT, contact_relation TEXT, contact_phone TEXT,
  consent_at TIMESTAMPTZ,                -- the user agreed to the check-in calls
  contact_consent_at TIMESTAMPTZ,        -- the user confirmed the contact knows and agrees to be called
  updated_at TIMESTAMPTZ DEFAULT now());

-- one row per scheduled check-in (user, day, time)
CREATE TABLE IF NOT EXISTS checkin_runs (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL, slot_time TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'calling',  -- calling | answered | contact | contact_reached | contact_unreached | no_contact
  attempts INT NOT NULL DEFAULT 0,        -- tries on the user
  contact_attempts INT NOT NULL DEFAULT 0,
  next_try_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, slot_date, slot_time));

-- every phone call placed for a run
CREATE TABLE IF NOT EXISTS checkin_calls (
  id SERIAL PRIMARY KEY,
  run_id INT NOT NULL REFERENCES checkin_runs(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                     -- 'patient' or 'contact'
  attempt_no INT NOT NULL,
  attempt_id TEXT,
  status TEXT NOT NULL DEFAULT 'placed',  -- placed | answered | missed | failed
  error TEXT,
  placed_at TIMESTAMPTZ DEFAULT now(), checked_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS checkin_calls_run_idx ON checkin_calls (run_id);
