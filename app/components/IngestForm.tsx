'use client';

// useActionState (React 19) threads form state through a Server Action:
// the action receives (prevState, formData) and returns the new state.
// The component re-renders with the new state without a full page load.
import { useActionState } from 'react';
import { ingestEventsAction } from '../actions';

type ActionState = { error?: string; success?: string };

const EXAMPLE_EVENTS = JSON.stringify(
  [
    { timestamp: '2026-08-31T09:00:00Z', type: 'login_failed',  user: 'alice', host: 'workstation-01', sourceIp: '192.0.2.10' },
    { timestamp: '2026-08-31T09:01:00Z', type: 'login_failed',  user: 'alice', host: 'workstation-01', sourceIp: '192.0.2.10' },
    { timestamp: '2026-08-31T09:02:00Z', type: 'login_success', user: 'alice', host: 'workstation-01', sourceIp: '192.0.2.10' },
  ],
  null,
  2
);

export function IngestForm() {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(
    ingestEventsAction,
    {}
  );

  return (
    <form action={formAction}>
      <div>
        <label htmlFor="events">
          <strong>Event data (JSON array)</strong>
        </label>
      </div>
      <textarea
        id="events"
        name="events"
        rows={12}
        cols={72}
        defaultValue={EXAMPLE_EVENTS}
        style={{ fontFamily: 'monospace', fontSize: '0.85rem', display: 'block', marginTop: '0.5rem' }}
      />
      <div style={{ marginTop: '0.5rem' }}>
        <button type="submit" disabled={isPending}>
          {isPending ? 'Submitting…' : 'Create analysis job'}
        </button>
      </div>
      {state.error   && <p style={{ color: 'crimson',  marginTop: '0.5rem' }}>Error: {state.error}</p>}
      {state.success && <p style={{ color: 'darkgreen', marginTop: '0.5rem' }}>{state.success}</p>}
    </form>
  );
}
