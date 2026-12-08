-- kismat-api D1 schema (database: kismat-db)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  created INTEGER
);

CREATE TABLE IF NOT EXISTS codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT,
  expires INTEGER,
  tries INTEGER,
  sent_count INTEGER,
  window_start INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT,
  created INTEGER
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY,
  data TEXT,
  updated INTEGER
);

CREATE TABLE IF NOT EXISTS subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT,
  sub TEXT,
  tz_offset INTEGER,
  hour INTEGER,
  last_sent TEXT,
  created INTEGER,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS subs_hour ON subs(hour);

-- added later; run once on databases made before the ip column existed:
-- ALTER TABLE subs ADD COLUMN ip TEXT;
