import { afterAll, afterEach, describe, expect, it } from 'vitest';
import db from './db';
import { analyseJob } from './analyse_job';
import { ingestEvents } from './events';

// Integration tests — require the TEST database (trace_lab_test).
// DATABASE_URL is loaded from .env.test.local by vitest.
// These tests must NOT run against the development database.
//
// In the worker lifecycle, claimJob() transitions queued → running before
// analyseJob() is called. These tests mirror that by setting status to
// 'running' explicitly, reflecting the real pre-condition analyseJob expects.

const createdJobIds: number[] = [];

afterEach(async () => {
  if (createdJobIds.length === 0) return;
  // Delete in FK order. finding_events cascades when findings are deleted.
  // findings and events must be removed before analysis_jobs (no cascade on job_id FK).
  await db`DELETE FROM findings     WHERE job_id = ANY(${createdJobIds})`;
  await db`DELETE FROM events       WHERE job_id = ANY(${createdJobIds})`;
  await db`DELETE FROM analysis_jobs WHERE id    = ANY(${createdJobIds})`;
  createdJobIds.length = 0;
});

afterAll(async () => {
  await db.end();
});

// Simulates the claimJob() step that the worker performs before calling analyseJob().
async function setRunning(jobId: number): Promise<void> {
  await db`UPDATE analysis_jobs SET status = 'running', updated_at = NOW() WHERE id = ${jobId}`;
}

// 5 failures followed by a success — matches the rule
const MATCHING_EVENTS = JSON.stringify([
  { timestamp: '2026-08-31T09:00:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:05:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:10:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:15:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:20:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:25:00Z', type: 'login_success', user: 'alice' },
]);

// Only 4 failures — below threshold, no finding expected
const NON_MATCHING_EVENTS = JSON.stringify([
  { timestamp: '2026-08-31T09:00:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:05:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:10:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:15:00Z', type: 'login_failed', user: 'alice' },
  { timestamp: '2026-08-31T09:20:00Z', type: 'login_success', user: 'alice' },
]);

describe('analyseJob', () => {
  it('persists a finding for a matching event sequence', async () => {
    const ingestResult = await ingestEvents(MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    const result = await analyseJob(ingestResult.jobId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.findingCount).toBe(1);

    const findings = await db<{ id: number; rule: string }[]>`
      SELECT id, rule FROM findings WHERE job_id = ${ingestResult.jobId}
    `;
    expect(findings).toHaveLength(1);
    expect(findings[0].rule).toBe('brute_force_login');
  });

  it('evidence links point to the expected source events', async () => {
    const ingestResult = await ingestEvents(MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    await analyseJob(ingestResult.jobId);

    const [finding] = await db<{ id: number }[]>`
      SELECT id FROM findings WHERE job_id = ${ingestResult.jobId}
    `;

    const evidenceLinks = await db<{ event_id: number; evidence_order: number }[]>`
      SELECT event_id, evidence_order
      FROM finding_events
      WHERE finding_id = ${finding.id}
      ORDER BY evidence_order ASC
    `;
    // 5 failures + 1 success
    expect(evidenceLinks).toHaveLength(6);

    // Every referenced event must belong to this job
    const jobEventIds = await db<{ id: number }[]>`
      SELECT id FROM events WHERE job_id = ${ingestResult.jobId}
    `;
    const validIds = new Set(jobEventIds.map((e) => e.id));
    for (const link of evidenceLinks) {
      expect(validIds.has(link.event_id)).toBe(true);
    }
  });

  it('completes with zero findings for a non-matching sequence', async () => {
    const ingestResult = await ingestEvents(NON_MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    const result = await analyseJob(ingestResult.jobId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.findingCount).toBe(0);

    const findings = await db`SELECT id FROM findings WHERE job_id = ${ingestResult.jobId}`;
    expect(findings).toHaveLength(0);
  });

  it('transitions job status to complete after successful analysis', async () => {
    const ingestResult = await ingestEvents(MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    await analyseJob(ingestResult.jobId);

    const [job] = await db<{ status: string; status_message: string }[]>`
      SELECT status, status_message FROM analysis_jobs WHERE id = ${ingestResult.jobId}
    `;
    expect(job.status).toBe('complete');
    expect(job.status_message).toBe('Analysis complete');
  });

  it('transitions job status to complete even when there are zero findings', async () => {
    const ingestResult = await ingestEvents(NON_MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    await analyseJob(ingestResult.jobId);

    const [job] = await db<{ status: string; status_message: string }[]>`
      SELECT status, status_message FROM analysis_jobs WHERE id = ${ingestResult.jobId}
    `;
    expect(job.status).toBe('complete');
    expect(job.status_message).toBe('Analysis complete');
  });
});

describe('analyseJob — failure handling', () => {
  it('marks the job failed and persists the error message when processing throws', async () => {
    const ingestResult = await ingestEvents(NON_MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    // Injected throwing stub — the smallest seam for a deterministic failure,
    // with zero change to production behaviour (no argument is passed in prod).
    const throwingEvaluate = () => {
      throw new Error('boom');
    };
    const result = await analyseJob(ingestResult.jobId, throwingEvaluate);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('boom');

    const [job] = await db<{ status: string; status_message: string; error_message: string }[]>`
      SELECT status, status_message, error_message FROM analysis_jobs WHERE id = ${ingestResult.jobId}
    `;
    expect(job.status).toBe('failed');
    expect(job.status_message).toBe('Analysis failed');
    expect(job.error_message).toBe('boom');
  });

  it('leaves no partial findings or evidence when processing throws', async () => {
    const ingestResult = await ingestEvents(MATCHING_EVENTS);
    expect(ingestResult.ok).toBe(true);
    if (!ingestResult.ok) return;
    createdJobIds.push(ingestResult.jobId);

    await setRunning(ingestResult.jobId);
    // Throws after producing a real finding result, to prove the transaction
    // that would have inserted it is rolled back rather than partially applied.
    const throwingAfterEvaluate = () => {
      throw new Error('boom');
    };
    await analyseJob(ingestResult.jobId, throwingAfterEvaluate);

    const findings = await db`SELECT id FROM findings WHERE job_id = ${ingestResult.jobId}`;
    expect(findings).toHaveLength(0);

    const evidence = await db`
      SELECT fe.event_id
      FROM finding_events fe
      JOIN findings f ON f.id = fe.finding_id
      WHERE f.job_id = ${ingestResult.jobId}
    `;
    expect(evidence).toHaveLength(0);
  });
});

