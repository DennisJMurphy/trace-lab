-- Apply once against your local database:
--   psql $DATABASE_URL -f db/schema.sql

CREATE TABLE analysis_jobs (
  id         SERIAL      PRIMARY KEY,
  name       TEXT        NOT NULL,
  -- TEXT + CHECK rather than a PostgreSQL ENUM: adding status values later
  -- only requires updating this constraint, not an ALTER TYPE migration.
  status     TEXT        NOT NULL DEFAULT 'queued'
                         CHECK (status IN ('queued', 'running', 'complete', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE events (
  id          SERIAL      PRIMARY KEY,
  job_id      INTEGER     NOT NULL REFERENCES analysis_jobs(id),
  type        TEXT        NOT NULL,
  -- JSONB preserves the full original payload and supports indexed queries later.
  data        JSONB       NOT NULL DEFAULT '{}',
  occurred_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE findings (
  id          SERIAL      PRIMARY KEY,
  job_id      INTEGER     NOT NULL REFERENCES analysis_jobs(id),
  type        TEXT        NOT NULL,
  description TEXT        NOT NULL,
  severity    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The event→finding traceability join table is intentionally absent;
-- it will be added when analysis logic is introduced.
