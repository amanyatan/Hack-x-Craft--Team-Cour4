-- Requests from the public pricing page: a waitlist spot for a paid plan, or a pilot request from a clinic, employer, insurer or programme.
-- Safe to run more than once. Applied at start-up by db.js migrate().
CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,                 -- plus | family | clinic | organisation | programme | other
  name TEXT NOT NULL,
  organisation TEXT,
  email TEXT, phone TEXT,
  message TEXT,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),   -- they agreed to be contacted about this request
  created_at TIMESTAMPTZ DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL));
CREATE INDEX IF NOT EXISTS leads_created_idx ON leads (created_at DESC);
