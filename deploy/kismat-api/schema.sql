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

-- memory: what kismat learned about a person, synced between their devices (see src/memory.ts)
CREATE TABLE IF NOT EXISTS memories (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  v TEXT,
  n INTEGER,
  first INTEGER,
  last INTEGER,
  updated INTEGER,
  deleted INTEGER,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS memories_updated ON memories(user_id, updated);

CREATE TABLE IF NOT EXISTS events (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER,
  data TEXT,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS events_at ON events(user_id, at);

-- the answer bank: 250 question types x 60 chart combinations (lean y/m/n, element f/e/a/w, year phase 1-5), key like "yf1"
CREATE TABLE IF NOT EXISTS bank (
  intent TEXT NOT NULL,
  k TEXT NOT NULL,
  t TEXT NOT NULL,
  PRIMARY KEY (intent, k)
);
-- how many answers were asked for, per network per day ("*" is everyone): rate limit and spending cap
CREATE TABLE IF NOT EXISTS asks (
  k TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (k, day)
);
-- questions the bank had nothing close to, with no identity attached: what to write next
CREATE TABLE IF NOT EXISTS misses (
  day TEXT NOT NULL,
  q TEXT NOT NULL,
  sim REAL
);

-- answers already written, keyed by a hash of the question and the chart inputs (no identity): the same asking gets the same words
CREATE TABLE IF NOT EXISTS answers (
  h TEXT PRIMARY KEY,
  t TEXT NOT NULL,
  intent TEXT,
  sim REAL,
  day TEXT
);
