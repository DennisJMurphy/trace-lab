import { afterAll, afterEach, describe, expect, it } from 'vitest';
import db from './db';
import { canRetry, MAX_ATTEMPTS, retryJob } from './jobs';

// Integration tests — require the TEST database (trace_lab_test).
// DATABASE_URL is loaded from .env.test.local by vitest.
// These tests must NOT run against the development database.

const createdJobIds: number[] = [];

afterEach(async () => {
  if (createdJobIds.length === 0) return;
  await db`DELETE FROM analysis_jobs WHERE id = ANY(${createdJobIds})`;
  createdJobIds.length = 0;
});

afterAll(async () => {
  await db.end();
});

async function makeJob(status: string, attemptCount: number): Promise<number> {
  const [job] = await db<{ id: number }[]>`
    INSERT INTO analysis_jobs (name, status, attempt_count, error_message)
    VALUES ('test job', ${status}, ${attemptCount}, 'previous failure')
    RETURNING id
  `;
  createdJobIds.push(job.id);
  return job.id;
}

describe('canRetry', () => {
  it('allows retry for a failed job under the attempt limit', () => {
    expect(canRetry({ status: 'failed', attempt_count: 1 })).toBe(true);
  });

  it('refuses retry once attempt_count reaches the limit', () => {
    expect(canRetry({ status: 'failed', attempt_count: MAX_ATTEMPTS })).toBe(false);
  });

  it('refuses retry for a job that is not failed', () => {
    expect(canRetry({ status: 'complete', attempt_count: 1 })).toBe(false);
    expect(canRetry({ status: 'running', attempt_count: 1 })).toBe(false);
    expect(canRetry({ status: 'queued', attempt_count: 0 })).toBe(false);
  });
});

describe('retryJob', () => {
  it('requeues a failed job under the attempt limit', async () => {
    const jobId = await makeJob('failed', 1);

    const retried = await retryJob(jobId);

    expect(retried).toBe(true);
    const [job] = await db<{ status: string; error_message: string | null; status_message: string | null }[]>`
      SELECT status, error_message, status_message FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.status).toBe('queued');
  });

  it('clears stale error_message and status_message on retry', async () => {
    const jobId = await makeJob('failed', 1);

    await retryJob(jobId);

    const [job] = await db<{ error_message: string | null; status_message: string | null }[]>`
      SELECT error_message, status_message FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.error_message).toBeNull();
    expect(job.status_message).toBeNull();
  });

  it('does not reset attempt_count', async () => {
    const jobId = await makeJob('failed', 2);

    await retryJob(jobId);

    const [job] = await db<{ attempt_count: number }[]>`
      SELECT attempt_count FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.attempt_count).toBe(2);
  });

  it('refuses to retry a job that is not failed', async () => {
    const jobId = await makeJob('complete', 1);

    const retried = await retryJob(jobId);

    expect(retried).toBe(false);
    const [job] = await db<{ status: string }[]>`
      SELECT status FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.status).toBe('complete');
  });

  it('refuses to retry a job that has reached the attempt limit', async () => {
    const jobId = await makeJob('failed', MAX_ATTEMPTS);

    const retried = await retryJob(jobId);

    expect(retried).toBe(false);
    const [job] = await db<{ status: string }[]>`
      SELECT status FROM analysis_jobs WHERE id = ${jobId}
    `;
    expect(job.status).toBe('failed');
  });
});
