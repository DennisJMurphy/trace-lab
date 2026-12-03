import type { Event } from '../events';
import type { RuleResult } from './types';

// Rule: brute_force_login
//
// A finding is produced for a given user when:
//   - ≥ 5 login_failed events occur for that user
//   - followed by a login_success for the same user
//   - where all counted failures fall within the 30 minutes before the success
//
// Matching is on data.user only (no host or IP constraint).
// Unrelated event types are ignored and do not affect the sequence.
// Ordering is by occurred_at ASC, id ASC (deterministic tie-breaker).

const FAILURE_THRESHOLD = 5;
const WINDOW_MS = 30 * 60 * 1000;

export function evaluate(events: Event[]): RuleResult[] {
  // Sort deterministically regardless of input order
  const sorted = [...events].sort((a, b) => {
    const diff = a.occurred_at.getTime() - b.occurred_at.getTime();
    return diff !== 0 ? diff : a.id - b.id;
  });

  // Group by user
  const byUser = new Map<string, Event[]>();
  for (const event of sorted) {
    const user = typeof event.data.user === 'string' ? event.data.user : null;
    if (!user) continue;
    if (!byUser.has(user)) byUser.set(user, []);
    byUser.get(user)!.push(event);
  }

  const results: RuleResult[] = [];

  for (const [user, userEvents] of byUser) {
    for (const success of userEvents.filter((e) => e.type === 'login_success')) {
      const windowStart = new Date(success.occurred_at.getTime() - WINDOW_MS);

      const failures = userEvents.filter(
        (e) =>
          e.type === 'login_failed' &&
          e.occurred_at >= windowStart &&
          e.occurred_at <= success.occurred_at,
      );

      if (failures.length >= FAILURE_THRESHOLD) {
        results.push({
          rule: 'brute_force_login',
          description: `${failures.length} failed login attempt${failures.length === 1 ? '' : 's'} for user "${user}" followed by a successful login within 30 minutes.`,
          // failures in chronological order, then the triggering success
          evidenceEventIds: [...failures, success].map((e) => e.id),
        });
      }
    }
  }

  return results;
}
