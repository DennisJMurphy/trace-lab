import { afterAll, describe, expect, it } from 'vitest';
import db from './db';
import { createTestJob, getAnalysisJobs } from './jobs';

// Integration tests — require a running PostgreSQL instance.
// DATABASE_URL is loaded automatically from .env.local by vitest.

describe('createTestJob', () => {
  it('inserts a row and returns it with correct defaults', async () => {
    const job = await createTestJob();

    expect(job.id).toBeTypeOf('number');
    expect(job.name).toBe('Test analysis');
    expect(job.status).toBe('queued');
    expect(job.created_at).toBeInstanceOf(Date);

    await db`DELETE FROM analysis_jobs WHERE id = ${job.id}`;
  });
});

describe('getAnalysisJobs', () => {
  it('returns jobs ordered newest-first', async () => {
    const a = await createTestJob();
    const b = await createTestJob();

    const jobs = await getAnalysisJobs();
    const ids = jobs.map((j) => j.id);

    // b was inserted after a, so b must appear before a in the results
    expect(ids.indexOf(b.id)).toBeLessThan(ids.indexOf(a.id));

    // = ANY($1) is the postgres.js idiom for IN (...) with an array parameter.
    // postgres.js maps the JS array to a PostgreSQL array type automatically.
    await db`DELETE FROM analysis_jobs WHERE id = ANY(${[a.id, b.id]})`;
  });
});

// POOL TEARDOWN: postgres.js keeps connections open until told otherwise.
// end() drains the pool gracefully so the test process can exit cleanly.
// A single afterAll at the module level covers both describe blocks.
afterAll(async () => {
  await db.end();
});
