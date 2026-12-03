import db from '../lib/db';
import type postgres from 'postgres';

// CONCURRENCY CONCEPT — SELECT FOR UPDATE SKIP LOCKED:
//
// FOR UPDATE acquires an exclusive row-level lock on the selected row.
// A second transaction attempting to lock the same row would normally block
// until the first commits. SKIP LOCKED changes that: instead of blocking,
// the second transaction simply sees no row and returns null. Together they
// give safe non-blocking fan-out across multiple worker processes — each
// worker atomically claims a different job without either blocking or
// double-processing.
//
// The SELECT and UPDATE to 'running' are inside one transaction so the claim
// is atomic: no gap between reading and writing where another worker could
// claim the same row.

// claimWithClient is exported so tests can inject two separate connection
// pools to exercise SKIP LOCKED across genuinely independent sessions.
export async function claimWithClient(
  client: ReturnType<typeof postgres>,
): Promise<number | null> {
  return client.begin(async (sql) => {
    const [row] = await sql<{ id: number }[]>`
      SELECT id
      FROM analysis_jobs
      WHERE status = 'queued'
      ORDER BY created_at ASC, id ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `;

    if (!row) return null;

    // attempt_count is incremented here — the claim is where a processing
    // attempt actually begins, whether this is the first claim or a post-retry claim.
    await sql`
      UPDATE analysis_jobs
      SET status = 'running', status_message = 'Analysing events',
          attempt_count = attempt_count + 1, updated_at = NOW()
      WHERE id = ${row.id}
    `;

    return row.id;
  });
}

export function claimJob(): Promise<number | null> {
  return claimWithClient(db);
}
