import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEventsByJobId } from '../../../lib/events';
import { canRetry, getFindingsWithEvidenceByJobId, getJobById, MAX_ATTEMPTS } from '../../../lib/jobs';
import { JobPoller } from '../../components/JobPoller';
import { retryJobAction } from '../../actions';

// In Next.js 15+, dynamic route params arrive as a Promise and must be awaited.
export default async function JobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const jobId = parseInt(id, 10);

  if (isNaN(jobId)) notFound();

  const [job, events] = await Promise.all([
    getJobById(jobId),
    getEventsByJobId(jobId),
  ]);

  if (!job) notFound();

  const findings = await getFindingsWithEvidenceByJobId(jobId);

  const th: React.CSSProperties = { textAlign: 'left', paddingRight: '1.5rem', borderBottom: '1px solid #ccc' };
  const td: React.CSSProperties = { paddingRight: '1.5rem', verticalAlign: 'top' };

  return (
    <main style={{ padding: '2rem', fontFamily: 'monospace' }}>
      <JobPoller status={job.status} />
      <p><Link href="/">← All jobs</Link></p>

      <h1>Job #{job.id}</h1>
      <table style={{ marginBottom: '2rem' }}>
        <tbody>
          <tr><td style={td}><strong>Name</strong></td><td>{job.name}</td></tr>
          <tr><td style={td}><strong>Status</strong></td><td>{job.status}{job.status_message ? ` — ${job.status_message}` : ''}</td></tr>
          <tr><td style={td}><strong>Attempts</strong></td><td>{job.attempt_count} / {MAX_ATTEMPTS}</td></tr>
          <tr><td style={td}><strong>Created</strong></td><td>{job.created_at.toISOString()}</td></tr>
          <tr><td style={td}><strong>Events</strong></td><td>{events.length}</td></tr>
        </tbody>
      </table>

      <h2>Events</h2>
      {events.length === 0 ? (
        <p>No events stored.</p>
      ) : (
        <table style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={th}>ID</th>
              <th style={th}>Type</th>
              <th style={th}>Occurred at</th>
              <th style={th}>Data</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td style={td}>{event.id}</td>
                <td style={td}>{event.type}</td>
                <td style={td}>{event.occurred_at.toISOString()}</td>
                {/* JSON.stringify makes the JSONB data column inspectable */}
                <td style={{ ...td, fontSize: '0.85em' }}>{JSON.stringify(event.data)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(job.status === 'complete' || job.status === 'failed') && (
        <>
          <h2>Findings</h2>
          {job.status === 'failed' && (
            <>
              <p>Analysis failed{job.error_message ? `: ${job.error_message}` : '.'}</p>
              {canRetry(job) ? (
                <form action={retryJobAction} style={{ marginBottom: '1rem' }}>
                  <input type="hidden" name="jobId" value={job.id} />
                  <button type="submit">Retry</button>
                </form>
              ) : (
                <p>Retry limit reached ({job.attempt_count} / {MAX_ATTEMPTS} attempts).</p>
              )}
            </>
          )}
          {job.status === 'complete' && findings.length === 0 && (
            <p>Analysis complete — no findings.</p>
          )}
          {findings.map((finding) => (
            <details key={finding.id} style={{ marginBottom: '1rem' }}>
              <summary style={{ cursor: 'pointer' }}>
                <strong>{finding.rule}</strong> — {finding.description}
              </summary>
              <p style={{ marginLeft: '1rem', color: '#555' }}>
                Detected: {finding.created_at.toISOString()}
              </p>
              <table style={{ borderCollapse: 'collapse', marginLeft: '1rem' }}>
                <thead>
                  <tr>
                    <th style={th}>#</th>
                    <th style={th}>Type</th>
                    <th style={th}>Occurred at</th>
                    <th style={th}>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {finding.evidence.map((event, i) => (
                    <tr key={event.id}>
                      <td style={td}>{i + 1}</td>
                      <td style={td}>{event.type}</td>
                      <td style={td}>{event.occurred_at.toISOString()}</td>
                      <td style={{ ...td, fontSize: '0.85em' }}>{JSON.stringify(event.data)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          ))}
        </>
      )}
    </main>
  );
}
