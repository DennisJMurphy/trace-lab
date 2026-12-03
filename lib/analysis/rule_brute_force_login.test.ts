import { describe, expect, it } from 'vitest';
import { evaluate } from './rule_brute_force_login';
import type { Event } from '../events';

// Pure unit tests — no database required.

function makeEvent(
  id: number,
  type: Event['type'],
  user: string,
  offsetMinutes: number,
): Event {
  return {
    id,
    job_id: 1,
    type,
    occurred_at: new Date(Date.UTC(2026, 7, 31, 9, offsetMinutes, 0)),
    data: { user },
    created_at: new Date(Date.UTC(2026, 7, 31, 8, 0, 0)),
  };
}

describe('evaluate — brute_force_login rule', () => {
  it('produces no finding when fewer than 5 failures precede a success', () => {
    const events = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 1),
      makeEvent(3, 'login_failed', 'alice', 2),
      makeEvent(4, 'login_failed', 'alice', 3),
      makeEvent(5, 'login_success', 'alice', 4),
    ];
    expect(evaluate(events)).toHaveLength(0);
  });

  it('produces a finding when exactly 5 failures precede a success', () => {
    const events = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 1),
      makeEvent(3, 'login_failed', 'alice', 2),
      makeEvent(4, 'login_failed', 'alice', 3),
      makeEvent(5, 'login_failed', 'alice', 4),
      makeEvent(6, 'login_success', 'alice', 5),
    ];
    const results = evaluate(events);
    expect(results).toHaveLength(1);
    expect(results[0].rule).toBe('brute_force_login');
    // all 5 failures + the success must appear in evidence
    expect(results[0].evidenceEventIds).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('excludes failures that fall outside the 30-minute window', () => {
    // failure at offset 0 is 31 minutes before the success at offset 31 — outside window
    // failures at 10, 15, 20, 25 are inside the window: only 4 → no finding
    const events = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 10),
      makeEvent(3, 'login_failed', 'alice', 15),
      makeEvent(4, 'login_failed', 'alice', 20),
      makeEvent(5, 'login_failed', 'alice', 25),
      makeEvent(6, 'login_success', 'alice', 31),
    ];
    expect(evaluate(events)).toHaveLength(0);
  });

  it('does not combine failures from different users', () => {
    // alice has 3 failures, bob has 3 failures — neither reaches threshold alone
    const events = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 1),
      makeEvent(3, 'login_failed', 'alice', 2),
      makeEvent(4, 'login_failed', 'bob', 3),
      makeEvent(5, 'login_failed', 'bob', 4),
      makeEvent(6, 'login_failed', 'bob', 5),
      makeEvent(7, 'login_success', 'alice', 6),
    ];
    expect(evaluate(events)).toHaveLength(0);
  });

  it('produces the same result regardless of input array order', () => {
    const ordered = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 1),
      makeEvent(3, 'login_failed', 'alice', 2),
      makeEvent(4, 'login_failed', 'alice', 3),
      makeEvent(5, 'login_failed', 'alice', 4),
      makeEvent(6, 'login_success', 'alice', 5),
    ];
    const shuffled = [ordered[5], ordered[2], ordered[0], ordered[4], ordered[1], ordered[3]];
    const result = evaluate(shuffled);
    expect(result).toHaveLength(1);
    expect(result[0].evidenceEventIds).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('ignores unrelated event types and does not include them in evidence', () => {
    const events = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 1),
      makeEvent(3, 'network_connection', 'alice', 2),
      makeEvent(4, 'login_failed', 'alice', 3),
      makeEvent(5, 'login_failed', 'alice', 4),
      makeEvent(6, 'login_failed', 'alice', 5),
      makeEvent(7, 'login_success', 'alice', 6),
    ];
    const results = evaluate(events);
    expect(results).toHaveLength(1);
    expect(results[0].evidenceEventIds).not.toContain(3);
    expect(results[0].evidenceEventIds).toHaveLength(6); // 5 failures + 1 success
  });

  it('produces separate findings for separate users who each trigger the rule', () => {
    const events = [
      makeEvent(1, 'login_failed', 'alice', 0),
      makeEvent(2, 'login_failed', 'alice', 1),
      makeEvent(3, 'login_failed', 'alice', 2),
      makeEvent(4, 'login_failed', 'alice', 3),
      makeEvent(5, 'login_failed', 'alice', 4),
      makeEvent(6, 'login_success', 'alice', 5),
      makeEvent(7, 'login_failed', 'bob', 6),
      makeEvent(8, 'login_failed', 'bob', 7),
      makeEvent(9, 'login_failed', 'bob', 8),
      makeEvent(10, 'login_failed', 'bob', 9),
      makeEvent(11, 'login_failed', 'bob', 10),
      makeEvent(12, 'login_success', 'bob', 11),
    ];
    expect(evaluate(events)).toHaveLength(2);
  });
});
