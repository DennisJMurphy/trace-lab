-- Apply against your database after db/schema.sql:
--   psql $DATABASE_URL -f db/migration_02.sql

-- occurred_at is now required (timestamp is a required input field)
ALTER TABLE events
  ALTER COLUMN occurred_at SET NOT NULL;

-- Enforce the valid event type set at the database level
ALTER TABLE events
  ADD CONSTRAINT events_type_check
  CHECK (type IN ('login_failed', 'login_success', 'network_connection', 'account_created', 'process_started'));
