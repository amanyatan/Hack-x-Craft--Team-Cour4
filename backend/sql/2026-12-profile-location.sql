-- The user's saved location (added from the profile page with "Use my location"). Stored only with the profile consent.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location_label TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location_at TIMESTAMPTZ;
