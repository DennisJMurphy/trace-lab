-- Apply against your database after db/migration_03.sql:
--   psql $DATABASE_URL -f db/migration_04.sql

-- Human-readable progress message set by the worker at each status transition.
-- NULL means no message has been written yet (valid for pre-existing jobs).
-- Only the worker writes this column; Next.js reads it.
ALTER TABLE analysis_jobs
  ADD COLUMN status_message TEXT;
