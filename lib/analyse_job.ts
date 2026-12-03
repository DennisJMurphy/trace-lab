import db from './db';
import type { Event } from './events';
import { evaluate } from './analysis/rule_brute_force_login';
import type { RuleResult } from './analysis/types';

export type AnalyseResult =
  | { ok: true; findingCount: number }
  | { ok: false; error: string };

// ARCHITECTURE NOTE — transaction boundaries and pre-conditions:
//
// Pre-condition: the job must already be in 'running' status. In production
// the worker calls claimJob() first, which atomically transitions queued →
// running. analyseJob() therefore owns only the running → complete/failed leg.
//
// The findings transaction covers: finding inserts, evidence-link inserts,
// and the 'complete' status update. If any step throws, Postgres rolls back
// the entire transaction — no partial finding, no premature 'complete'.
//
// DUPLICATE FINDINGS: running analysis twice on the same job will insert
// duplicate findings because there is no unique constraint to prevent it.
// This is left unsolved intentionally; idempotent reprocessing is a learning
// goal for a later iteration.

export async function analyseJob(
  jobId: number,
  // Injectable seam for deterministic failure testing: production code never
  // passes a second argument, so behaviour is unchanged by default.
  evaluateFn: (events: Event[]) => RuleResult[] = evaluate,
): Promise<AnalyseResult> {
  try {
    // Load events in deterministic order; the rule re-sorts in memory too,
    // but ordering here makes the input explicit and easy to audit.
    const events = await db<Event[]>`
      SELECT id, job_id, type, occurred_at, data, created_at
      FROM events
      WHERE job_id = ${jobId}
      ORDER BY occurred_at ASC, id ASC
    `;

    const results = evaluateFn(events);

    await db.begin(async (sql) => {
      for (const result of results) {
        const [finding] = await sql<{ id: number }[]>`
          INSERT INTO findings (job_id, rule, type, description)
          VALUES (${jobId}, ${result.rule}, ${result.rule}, ${result.description})
          RETURNING id
        `;

        if (result.evidenceEventIds.length > 0) {
          const evidenceRows = result.evidenceEventIds.map((eventId, i) => ({
            finding_id: finding.id,
            event_id: eventId,
            evidence_order: i,
          }));
          await sql`INSERT INTO finding_events ${sql(evidenceRows)}`;
        }
      }

      await sql`
        UPDATE analysis_jobs
        SET status = 'complete', status_message = 'Analysis complete', updated_at = NOW()
        WHERE id = ${jobId}
      `;
    });

    return { ok: true, findingCount: results.length };
  } catch (err) {
    // The findings transaction rolled back; mark the job failed so its state
    // is not stuck at "running."
    const message = err instanceof Error ? err.message : 'Unknown error';
    await db`
      UPDATE analysis_jobs
      SET status = 'failed', status_message = 'Analysis failed', error_message = ${message}, updated_at = NOW()
      WHERE id = ${jobId}
    `;
    return { ok: false, error: message };
  }
}
