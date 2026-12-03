'use server';

// 'use server' at the top of a file marks every exported function as a
// Server Action. At build time Next.js replaces these functions in client
// bundles with a POST-based stub; the real implementation stays on the server.

import { revalidatePath } from 'next/cache';
import { ingestEvents } from '../lib/events';
import { createTestJob, retryJob } from '../lib/jobs';

export async function createJob(): Promise<void> {
  await createTestJob();
  // revalidatePath tells Next.js the cached data for '/' is stale.
  // Because this runs inside a Server Action, Next.js re-renders the route
  // server-side and delivers the fresh RSC payload in the same HTTP response —
  // no separate client fetch is needed to see the new row.
  revalidatePath('/');
}

type IngestActionState = { error?: string; success?: string };

// useActionState requires the action to accept prevState as its first argument.
// We ignore it here since the result is stateless (success clears on navigation).
export async function ingestEventsAction(
  _prevState: IngestActionState,
  formData: FormData
): Promise<IngestActionState> {
  const rawJson = formData.get('events');
  if (typeof rawJson !== 'string' || rawJson.trim() === '') {
    return { error: 'No event data submitted.' };
  }

  const result = await ingestEvents(rawJson);

  if (!result.ok) {
    return { error: result.error };
  }

  revalidatePath('/');
  return { success: `Job #${result.jobId} created with ${result.eventCount} event${result.eventCount === 1 ? '' : 's'}.` };
}

// Reuses the existing queued → worker path: this only flips the job back to
// 'queued'. The worker claims and processes it exactly like any other job.
export async function retryJobAction(formData: FormData): Promise<void> {
  const jobId = parseInt(formData.get('jobId') as string, 10);
  if (isNaN(jobId)) return;

  await retryJob(jobId);
  revalidatePath(`/jobs/${jobId}`);
}
