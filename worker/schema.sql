-- Vizuly family data. Apply with:
--   npx wrangler d1 execute vizuly --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS families (
  id         TEXT PRIMARY KEY,
  rev        INTEGER NOT NULL DEFAULT 0,  -- bumped by every push
  story_lock INTEGER NOT NULL DEFAULT 0,  -- one story at a time, as a deadline
  created    INTEGER NOT NULL
);

-- One adult, one family.
CREATE TABLE IF NOT EXISTS users (
  sub       TEXT PRIMARY KEY,             -- Google's stable id
  email     TEXT NOT NULL,
  name      TEXT NOT NULL DEFAULT '',
  family_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invites (
  email     TEXT PRIMARY KEY,
  family_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,            -- the token itself is never stored
  sub        TEXT NOT NULL,
  expires    INTEGER NOT NULL
);

-- A NULL value is a deletion, kept so it reaches every other device.
CREATE TABLE IF NOT EXISTS records (
  family_id TEXT NOT NULL,
  key       TEXT NOT NULL,
  value     TEXT,
  rev       INTEGER NOT NULL,
  PRIMARY KEY (family_id, key)
);
CREATE INDEX IF NOT EXISTS records_by_rev ON records (family_id, rev);

-- Story minutes written per day, per family and in total (scope '*').
CREATE TABLE IF NOT EXISTS usage (
  day     TEXT NOT NULL,
  scope   TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  PRIMARY KEY (day, scope)
);
