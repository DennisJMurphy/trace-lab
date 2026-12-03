import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import db from '../lib/db';
import { analyseJob } from '../lib/analyse_job';
import { ingestEvents } from '../lib/events';
import { claimJob, claimWithClient } from './claim_job';

// Integration tests — require the TEST database (trace_lab_test).
// DATABASE_URL is loaded from .env.test.local by vitest.
// These tests must NOT run against the development database.
//
// The two-pool concurrency tests create independent postgres() instances to
// simulate two separate worker processes. Each instance gets its own TCP
// connection pool, so their BEGIN transactions are truly independent sessions
// and FOR UPDATE SKIP LOCKED semantics are exercised across real sessions.

const createdJobIds: number[] = [];

beforeAll(async () => {
  // Remove any stale data left by previous crashed test runs. Safe because the
  // safety guard above guarantees this is trace_lab_test, never the dev DB.
  await db`DELETE FROM finding_events`;
  await db`DELETE FROM findings`;
  await db`DELETE FROM events`;
  await db`DELETE FROM analysis_jobs`;
});

afterEach(async () => {
  if (createdJobIds.length === 0) return;
  await db`DELETE FROM findings     WHERE job_id = ANY(${createdJobIds})`;
  await db`DELETE FROM events       WHERE job_id = ANY(${createdJobIds})`;
  await db`DELETE FROM analysis_jobs WHERE id    = ANY(${createdJobIds})`;
  createdJobIds.length = 0;
});

afterAll(async () => {
  await db.end();
});

async function makeQueuedJob(): Promise<number> {
  const [job] = await db<{ id: number }[]>`
    INSERT INTO analysis_jobs (name, status)
    VALUES ('test job', 'queued')
    RETURNING id
  `;
  createdJobIds.push(job.id);
  return job.id;
}

describe('claimJob', () => {
  it('claims a queued job and sets its status to running', async () => {
    const jobId = await makeQueuedJob();

    const claimed = await claimJob();

    expect(claimed).toBe(jobId);
    const [job] = await db<{ status: string; status_message: string; attempt_count: number }[]>`
      SELECT status, status_message, attempt_count FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.status).toBe('running');
    expect(job.status_message).toBe('Analysing events');
    expect(job.attempt_count).toBe(1);
  });

  it('returns null when no queued jobs exist', async () => {
    const claimed = await claimJob();
    expect(claimed).toBeNull();
  });

  it('does not claim a running job', async () => {
    const jobId = await makeQueuedJob();
    await db`UPDATE analysis_jobs SET status = 'running' WHERE id = ${jobId}`;
    expect(await claimJob()).toBeNull();
  });

  it('does not claim a complete job', async () => {
    const jobId = await makeQueuedJob();
    await db`UPDATE analysis_jobs SET status = 'complete' WHERE id = ${jobId}`;
    expect(await claimJob()).toBeNull();
  });

  it('does not claim a failed job', async () => {
    const jobId = await makeQueuedJob();
    await db`UPDATE analysis_jobs SET status = 'failed' WHERE id = ${jobId}`;
    expect(await claimJob()).toBeNull();
  });

  it('two concurrent claims against one job: exactly one succeeds', async () => {
    await makeQueuedJob();

    // Two independent pools simulate two worker processes.
    const poolA = postgres(process.env.DATABASE_URL!);
    const poolB = postgres(process.env.DATABASE_URL!);
    try {
      const [a, b] = await Promise.all([
        claimWithClient(poolA),
        claimWithClient(poolB),
      ]);

      // SKIP LOCKED means one session skips the already-locked row; exactly
      // one worker claims the job and the other sees nothing.
      const claimed = [a, b].filter((id) => id !== null);
      expect(claimed).toHaveLength(1);
    } finally {
      await poolA.end();
      await poolB.end();
    }
  });

  it('two concurrent claims against two jobs: each worker claims a different one', async () => {
    const idA = await makeQueuedJob();
    const idB = await makeQueuedJob();

    const poolA = postgres(process.env.DATABASE_URL!);
    const poolB = postgres(process.env.DATABASE_URL!);
    try {
      const [a, b] = await Promise.all([
        claimWithClient(poolA),
        claimWithClient(poolB),
      ]);

      expect(a).not.toBeNull();
      expect(b).not.toBeNull();
      // Each worker must have claimed a different job
      expect(a).not.toBe(b);
      expect([a, b].sort()).toEqual([idA, idB].sort());
    } finally {
      await poolA.end();
      await poolB.end();
    }
  });
});

describe('worker processing flow', () => {
  it('claim then analyse produces a finding and completes the job', async () => {
    const ingestResult = await ingestEvents(
      JSON.stringify([
        { timestamp: '2026-08-31T09:00:00Z', type: 'login_failed', user: 'alice' },
        { timestamp: '2026-08-31T09:05:00Z', type: 'login_failed', user: 'alice' },
        { timestamp: '2026-08-31T09:10:00Z', type: 'login_failed', user: 'alice' },
        { timestamp: '2026-08-31T09:15:00Z', type: 'login_failed', user: 'alice' },
        { timestamp: '2026-08-31T09:20:00Z', type: 'login_failed', user: 'alice' },
        { timestamp: '2026-08-31T09:25:00Z', type: 'login_success', user: 'alice' },
      ]),
    );
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    const jobId = await claimJob();
    expect(jobId).toBe(ingestResult.jobId);

    const result = await analyseJob(jobId!);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.findingCount).toBe(1);

    const [job] = await db<{ status: string }[]>`
      SELECT status FROM analysis_jobs WHERE id = ${ingestResult.jobId}
    `;
    expect(job.status).toBe('complete');

    const evidence = await db`
      SELECT fe.event_id
      FROM finding_events fe
      JOIN findings f ON f.id = fe.finding_id
      WHERE f.job_id = ${ingestResult.jobId}
    `;
    expect(evidence).toHaveLength(6);
  });

  it('claim then analyse with no matching events completes with zero findings', async () => {
    const ingestResult = await ingestEvents(
      JSON.stringify([
        { timestamp: '2026-08-31T09:00:00Z', type: 'login_failed', user: 'alice' },
        { timestamp: '2026-08-31T09:05:00Z', type: 'login_success', user: 'alice' },
      ]),
    );
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    const jobId = await claimJob();
    expect(jobId).toBe(ingestResult.jobId);

    const result = await analyseJob(jobId!);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.findingCount).toBe(0);

    const [job] = await db<{ status: string }[]>`
      SELECT status FROM analysis_jobs WHERE id = ${ingestResult.jobId}
    `;
    expect(job.status).toBe('complete');
  });
});

describe('retry', () => {
  it('a retried job is claimable again and attempt_count keeps incrementing', async () => {
    const jobId = await makeQueuedJob();

    // First attempt
    expect(await claimJob()).toBe(jobId);
    await db`UPDATE analysis_jobs SET status = 'failed' WHERE id = ${jobId}`;

    // Retry: back to queued (mirrors retryJob() in lib/jobs.ts)
    await db`UPDATE analysis_jobs SET status = 'queued' WHERE id = ${jobId}`;

    // Second attempt — claimable again via the same FOR UPDATE SKIP LOCKED path
    const reclaimed = await claimJob();
    expect(reclaimed).toBe(jobId);

    const [job] = await db<{ status: string; attempt_count: number }[]>`
      SELECT status, attempt_count FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.status).toBe('running');
    expect(job.attempt_count).toBe(2);
  });

  it('two workers cannot both claim the same retried job', async () => {
    const jobId = await makeQueuedJob();
    expect(await claimJob()).toBe(jobId);
    await db`UPDATE analysis_jobs SET status = 'queued' WHERE id = ${jobId}`;

    const poolA = postgres(process.env.DATABASE_URL!);
    const poolB = postgres(process.env.DATABASE_URL!);
    try {
      const [a, b] = await Promise.all([
        claimWithClient(poolA),
        claimWithClient(poolB),
      ]);
      const claimed = [a, b].filter((id) => id !== null);
      expect(claimed).toHaveLength(1);
      expect(claimed[0]).toBe(jobId);
    } finally {
      await poolA.end();
      await poolB.end();
    }
  });
});

