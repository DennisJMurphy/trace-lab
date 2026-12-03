import { z } from 'zod';
import db from './db';

export const EVENT_TYPES = [
  'login_failed',
  'login_success',
  'network_connection',
  'account_created',
  'process_started',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

// z.string().datetime({ offset: true }) requires a full ISO 8601 string
// with a timezone offset (e.g. "2026-08-31T09:00:00Z"). Bare dates or
// local datetimes without offset are rejected.
const EventInputSchema = z.object({
  timestamp: z.string().datetime({ offset: true }),
  type: z.enum(EVENT_TYPES),
  user: z.string().optional(),
  host: z.string().optional(),
  sourceIp: z.string().optional(),
});

const EventArraySchema = z
  .array(EventInputSchema)
  .min(1, 'At least one event is required.');

export type EventInput = z.infer<typeof EventInputSchema>;

export type Event = {
  id: number;
  job_id: number;
  type: EventType;
  occurred_at: Date;
  data: Record<string, unknown>;
  created_at: Date;
};

export type IngestResult =
  | { ok: true; jobId: number; eventCount: number }
  | { ok: false; error: string };

export async function ingestEvents(rawJson: string): Promise<IngestResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON.' };
  }

  const validation = EventArraySchema.safeParse(parsed);
  if (!validation.success) {
    const message = validation.error.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? `[${issue.path.join('.')}] ` : '';
        return `${path}${issue.message}`;
      })
      .join('; ');
    return { ok: false, error: message };
  }

  const events = validation.data;

  // TRANSACTION: the job INSERT and all event INSERTs share one connection
  // and one transaction inside db.begin(). If any INSERT throws, postgres.js
  // automatically issues ROLLBACK — the caller sees an error and the database
  // is left unchanged. No orphaned job, no partial event list.
  const outcome = await db.begin(async (sql) => {
    const [job] = await sql<{ id: number }[]>`
      INSERT INTO analysis_jobs (name, status)
      VALUES (${`Event analysis (${events.length} event${events.length === 1 ? '' : 's'})`}, 'queued')
      RETURNING id
    `;

    // Destructure promoted columns out; store the remainder in the JSONB data
    // column. type and occurred_at live in their own columns for queryability.
    const eventRows = events.map(({ timestamp, type, ...rest }) => ({
      job_id: job.id,
      type,
      occurred_at: new Date(timestamp),
      // postgres.js serialises plain objects to JSONB automatically
      data: rest,
    }));

    // sql(rows) generates a single multi-row VALUES clause — one round-trip
    // regardless of how many events are submitted.
    await sql`INSERT INTO events ${sql(eventRows)}`;

    return { jobId: job.id, eventCount: events.length };
  });

  return { ok: true, ...outcome };
}

export async function getEventsByJobId(jobId: number): Promise<Event[]> {
  return db<Event[]>`
    SELECT id, job_id, type, occurred_at, data, created_at
    FROM events
    WHERE job_id = ${jobId}
    ORDER BY occurred_at ASC
  `;
}
