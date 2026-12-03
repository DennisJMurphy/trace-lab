import Link from 'next/link';
import { getAnalysisJobsWithEventCounts } from '../lib/jobs';
import { createJob } from './actions';
import { IngestForm } from './components/IngestForm';

// This is a Server Component: it runs only on the server, so it can call
// getAnalysisJobsWithEventCounts() directly without going through an API route.
export default async function Home() {
  const jobs = await getAnalysisJobsWithEventCounts();

  return (
    <main style={{ padding: '2rem', fontFamily: 'monospace' }}>
      <h1>TraceLab — Analysis Jobs</h1>

      <section style={{ marginBottom: '3rem' }}>
        <h2>Ingest events</h2>
        {/* IngestForm is a Client Component: it uses useActionState for
            inline error/success feedback without a full page navigation. */}
        <IngestForm />
      </section>

      <section style={{ marginBottom: '3rem' }}>
        <h2>Create test job (no events)</h2>
        {/* form action={createJob} wires the submit button to the Server Action.
            No JavaScript is required on the client for the form to work. */}
        <form action={createJob}>
          <button type="submit">Create test job</button>
        </form>
      </section>

      <section>
        <h2>All jobs</h2>
        {jobs.length === 0 ? (
          <p>No jobs yet.</p>
        ) : (
          <table style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['ID', 'Name', 'Status', 'Events', 'Created'].map((h) => (
                  <th key={h} style={{ textAlign: 'left', paddingRight: '2rem' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td style={{ paddingRight: '2rem' }}>
                    {/* Tailwind preflight strips default <a> styling, so the
                        link affordance (underline + hover/focus) is explicit here. */}
                    <Link
                      href={`/jobs/${job.id}`}
                      className="underline underline-offset-2 decoration-1 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                    >
                      {job.id}
                    </Link>
                  </td>
                  <td style={{ paddingRight: '2rem' }}>{job.name}</td>
                  <td style={{ paddingRight: '2rem' }}>{job.status}</td>
                  <td style={{ paddingRight: '2rem' }}>{job.event_count}</td>
                  <td>{job.created_at.toISOString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
