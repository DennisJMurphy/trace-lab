-- Apply against your database after db/migration_02.sql:
--   psql $DATABASE_URL -f db/migration_03.sql

-- Which rule produced this finding (distinct from type, which may diverge later)
ALTER TABLE findings
  ADD COLUMN rule TEXT NOT NULL DEFAULT 'brute_force_login';

-- Evidence join table: normalized many-to-many between findings and events.
--
-- Many-to-many because one finding references multiple events (all failures +
-- the triggering success), and one event could theoretically support multiple
-- findings (e.g. overlapping windows). Normalising avoids duplicating payloads.
--
-- ON DELETE CASCADE on both FKs:
--   - deleting a finding removes its evidence links (orphaned links are meaningless)
--   - deleting an event removes only evidence links that reference it
--   - analysis_jobs → findings and analysis_jobs → events do not cascade, so
--     test cleanup must delete findings and events before deleting the job
CREATE TABLE finding_events (
  finding_id     INTEGER NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  event_id       INTEGER NOT NULL REFERENCES events(id)   ON DELETE CASCADE,
  -- preserves the order events are presented as evidence (failures then success)
  evidence_order INTEGER NOT NULL,
  PRIMARY KEY (finding_id, event_id)
);
