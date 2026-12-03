-- Apply against your database after db/migration_04.sql:
--   psql "postgres://Nis@localhost:5432/trace_lab" -f db/migration_05.sql
--   psql "postgres://Nis@localhost:5432/trace_lab_test" -f db/migration_05.sql

-- Number of processing attempts made so far (incremented by the worker's
-- claim step, once per claim). Starts at 0 for pre-existing/never-attempted jobs.
ALTER TABLE analysis_jobs
  ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;

-- Human-readable failure reason, distinct from status_message (a general
-- stage label). Set by analyseJob's failure path; cleared on retry.
ALTER TABLE analysis_jobs
  ADD COLUMN error_message TEXT;
