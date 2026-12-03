import { afterAll, afterEach, describe, expect, it } from 'vitest';
import db from './db';
import { getEventsByJobId, ingestEvents } from './events';

// Integration tests — require the TEST database (trace_lab_test).
// Set DATABASE_URL in .env.test.local to point at that database.
// These tests must NOT run against the development database.

// Track created job IDs so afterEach can clean up precisely by ID,
// even if a test assertion fails partway through.
const createdJobIds: number[] = [];

afterEach(async () => {
  if (createdJobIds.length === 0) return;
  // Delete in FK order: events reference analysis_jobs
  await db`DELETE FROM events     WHERE job_id = ANY(${createdJobIds})`;
  await db`DELETE FROM analysis_jobs WHERE id   = ANY(${createdJobIds})`;
  createdJobIds.length = 0;
});

afterAll(async () => {
  await db.end();
});

const VALID_EVENTS = JSON.stringify([
  {
    timestamp: '2026-08-31T09:00:00Z',
    type: 'login_failed',
    user: 'alice',
    host: 'workstation-01',
    sourceIp: '192.0.2.10',
  },
  {
    timestamp: '2026-08-31T09:01:00Z',
    type: 'login_success',
    user: 'alice',
    host: 'workstation-01',
    sourceIp: '192.0.2.10',
  },
]);

describe('ingestEvents — valid input', () => {
  it('creates a queued analysis job and associates all events', async () => {
    const result = await ingestEvents(VALID_EVENTS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    createdJobIds.push(result.jobId);

    expect(result.eventCount).toBe(2);

    const [job] = await db<{ status: string }[]>`
      SELECT status FROM analysis_jobs WHERE id = ${result.jobId}
    `;
    expect(job.status).toBe('queued');

    const events = await getEventsByJobId(result.jobId);
    expect(events).toHaveLength(2);
    expect(events[0].type).toBe('login_failed');
    expect(events[0].occurred_at).toBeInstanceOf(Date);
    // Optional fields land in the JSONB data column, not in top-level columns
    expect((events[0].data as Record<string, unknown>).user).toBe('alice');
  });
});

describe('ingestEvents — invalid input', () => {
  it('rejects malformed JSON', async () => {
    const result = await ingestEvents('not json {');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/invalid json/i);
  });

  it('rejects a non-array payload', async () => {
    const result = await ingestEvents(JSON.stringify({ type: 'login_failed' }));
    expect(result.ok).toBe(false);
  });

  it('rejects an empty array', async () => {
    const result = await ingestEvents(JSON.stringify([]));
    expect(result.ok).toBe(false);
  });

  it('rejects a missing required field', async () => {
    const result = await ingestEvents(
      JSON.stringify([{ type: 'login_failed' }]) // no timestamp
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('timestamp');
  });

  it('rejects an unsupported event type', async () => {
    const result = await ingestEvents(
      JSON.stringify([{ timestamp: '2026-08-31T09:00:00Z', type: 'not_a_real_type' }])
    );
    expect(result.ok).toBe(false);
  });

  it('rejects a malformed timestamp', async () => {
    const result = await ingestEvents(
      JSON.stringify([{ timestamp: '2026-08-31', type: 'login_failed' }])
    );
    expect(result.ok).toBe(false);
  });

  it('persists nothing when any event is invalid (atomicity)', async () => {
    const mixed = JSON.stringify([
      { timestamp: '2026-08-31T09:00:00Z', type: 'login_failed', user: 'alice' },
      { timestamp: '2026-08-31T09:01:00Z', type: 'not_real' }, // invalid
    ]);
    const [jobsBefore] = await db<{ count: string }[]>`
      SELECT COUNT(*)::TEXT AS count FROM analysis_jobs
    `;
    const result = await ingestEvents(mixed);
    expect(result.ok).toBe(false);
    const [jobsAfter] = await db<{ count: string }[]>`
      SELECT COUNT(*)::TEXT AS count FROM analysis_jobs
    `;
    // No new job was created
    expect(jobsAfter.count).toBe(jobsBefore.count);
  });
});
