import db from '../lib/db';
import { analyseJob } from '../lib/analyse_job';
import { claimJob } from './claim_job';

// ARCHITECTURE NOTE — worker vs request lifecycle:
//
// Next.js ingestion creates jobs in 'queued'. This worker process runs
// independently, polls PostgreSQL for queued jobs, and processes them.
// No HTTP request stays open while analysis runs.
//
// KNOWN LIMITATION: if this process crashes after claimJob() marks a job
// 'running' but before analysis completes, that job stays stuck in 'running'.
// Recovery of abandoned 'running' jobs is a deliberate goal of a later iteration.

const POLL_INTERVAL_MS = 1000;

let stopping = false;

process.on('SIGINT', () => {
  stopping = true;
});
process.on('SIGTERM', () => {
  stopping = true;
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run(): Promise<void> {
  console.log('Worker started');

  while (!stopping) {
    try {
      const jobId = await claimJob();

      if (jobId !== null) {
        console.log(`Worker: claimed job ${jobId}`);
        const result = await analyseJob(jobId);
        if (result.ok) {
          console.log(
            `Worker: job ${jobId} complete — ${result.findingCount} finding${result.findingCount === 1 ? '' : 's'}`,
          );
        } else {
          console.error(`Worker: job ${jobId} failed — ${result.error}`);
        }
      } else {
        await sleep(POLL_INTERVAL_MS);
      }
    } catch (err) {
      console.error('Worker: unexpected error in poll loop:', err);
      await sleep(POLL_INTERVAL_MS);
    }
  }

  console.log('Worker stopping');
  await db.end();
  process.exit(0);
}

run().catch((err) => {
  console.error('Worker: fatal error:', err);
  process.exit(1);
});
