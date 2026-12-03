import db from './db';
import type { Event } from './events';

export type AnalysisJob = {
  id: number;
  name: string;
  status: 'queued' | 'running' | 'complete' | 'failed';
  status_message: string | null;
  attempt_count: number;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
};

// Total attempts allowed for a job (first attempt + retries).
export const MAX_ATTEMPTS = 3;

export function canRetry(job: Pick<AnalysisJob, 'status' | 'attempt_count'>): boolean {
  return job.status === 'failed' && job.attempt_count < MAX_ATTEMPTS;
}

export type AnalysisJobWithEventCount = AnalysisJob & { event_count: number };

// PARAMETERIZATION: Every ${...} inside a postgres.js tagged template is sent
// to PostgreSQL as a separate query parameter ($1, $2, …), never interpolated
// into the SQL string. This is enforced structurally by the tagged template —
// you physically cannot accidentally write a string-concatenated query here.
//
// PREPARED STATEMENTS: postgres.js uses the extended query protocol by default,
// so each unique query text is parsed and planned once then reused. You get the
// performance benefit of prepared statements without any explicit PREPARE calls.

export async function getAnalysisJobs(): Promise<AnalysisJob[]> {
  return db<AnalysisJob[]>`
    SELECT id, name, status, status_message, attempt_count, error_message, created_at, updated_at
    FROM analysis_jobs
    ORDER BY created_at DESC
  `;
}

export async function getAnalysisJobsWithEventCounts(): Promise<AnalysisJobWithEventCount[]> {
  return db<AnalysisJobWithEventCount[]>`
    SELECT j.id, j.name, j.status, j.status_message, j.attempt_count, j.error_message,
           j.created_at, j.updated_at,
           COUNT(e.id)::INTEGER AS event_count
    FROM analysis_jobs j
    LEFT JOIN events e ON e.job_id = j.id
    GROUP BY j.id
    ORDER BY j.created_at DESC
  `;
}

export async function getJobById(id: number): Promise<AnalysisJob | null> {
  const [job] = await db<AnalysisJob[]>`
    SELECT id, name, status, status_message, attempt_count, error_message, created_at, updated_at
    FROM analysis_jobs
    WHERE id = ${id}
  `;
  return job ?? null;
}

// Re-checks eligibility in the WHERE clause so the read (canRetry) and the
// write can never race: only a job that is still 'failed' and under the
// attempt limit at the moment of the UPDATE is actually requeued.
// attempt_count is NOT reset here — it is a running total across the job's
// lifetime; the worker's claim step increments it when the next attempt begins.
export async function retryJob(id: number): Promise<boolean> {
  const rows = await db<{ id: number }[]>`
    UPDATE analysis_jobs
    SET status = 'queued', status_message = NULL, error_message = NULL, updated_at = NOW()
    WHERE id = ${id} AND status = 'failed' AND attempt_count < ${MAX_ATTEMPTS}
    RETURNING id
  `;
  return rows.length > 0;
}

export async function createTestJob(): Promise<AnalysisJob> {
  // RETURNING lets us get the server-assigned id and timestamps back in one
  // round-trip instead of doing a separate SELECT after the INSERT.
  const [job] = await db<AnalysisJob[]>`
    INSERT INTO analysis_jobs (name, status)
    VALUES ('Test analysis', 'queued')
    RETURNING id, name, status, status_message, attempt_count, error_message, created_at, updated_at
  `;
  return job;
}

export type Finding = {
  id: number;
  job_id: number;
  rule: string;
  type: string;
  description: string;
  severity: string | null;
  created_at: Date;
};

export type FindingWithEvidence = Finding & { evidence: Event[] };

type EvidenceRow = Event & { finding_id: number };

export async function getFindingsWithEvidenceByJobId(
  jobId: number,
): Promise<FindingWithEvidence[]> {
  const findings = await db<Finding[]>`
    SELECT id, job_id, rule, type, description, severity, created_at
    FROM findings
    WHERE job_id = ${jobId}
    ORDER BY created_at ASC
  `;

  if (findings.length === 0) return [];

  const findingIds = findings.map((f) => f.id);

  const evidenceRows = await db<EvidenceRow[]>`
    SELECT fe.finding_id,
           e.id, e.job_id, e.type, e.occurred_at, e.data, e.created_at
    FROM finding_events fe
    JOIN events e ON e.id = fe.event_id
    WHERE fe.finding_id = ANY(${findingIds})
    ORDER BY fe.finding_id ASC, fe.evidence_order ASC
  `;

  const evidenceByFinding = new Map<number, Event[]>();
  for (const { finding_id, ...event } of evidenceRows) {
    if (!evidenceByFinding.has(finding_id)) evidenceByFinding.set(finding_id, []);
    evidenceByFinding.get(finding_id)!.push(event as Event);
  }

  return findings.map((f) => ({ ...f, evidence: evidenceByFinding.get(f.id) ?? [] }));
}
