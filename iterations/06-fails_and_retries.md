# Iteration 06 — Failures and Retries

## Goal

Teach TraceLab to handle analysis failures deliberately rather than treating them as terminal accidents.

At the end of this iteration:

* worker failures are persisted clearly;
* failed jobs can be retried intentionally;
* retry count is tracked;
* retry behaviour is bounded;
* the UI shows failure/retry state;
* retries reuse the existing queue/worker path.

The core learning goal is:

**What state does a background job need in order to fail safely and be tried again?**

Do not solve worker-crash recovery or abandoned `running` jobs yet.

---

## Starting Point

TraceLab currently supports:

```text
queued → running → complete
               ↘ failed
```

The worker claims queued jobs through PostgreSQL, processes them independently of Next.js, and persists findings/evidence.

The UI observes worker state through polling.

A failed job currently has no retry lifecycle.

Iteration 06 should add one.

---

## 1. Define Retry Semantics

Before implementation, propose the smallest coherent retry policy.

Recommended starting point:

* retries are explicit rather than automatic;
* user can retry a failed job;
* retry puts the existing job back into `queued`;
* worker then claims it normally;
* retry count increments;
* maximum retry count is bounded.

A reasonable default maximum is 3 attempts total, but propose the exact semantics before implementation.

Be explicit about whether the counter means:

* number of attempts;
* number of retries after the first attempt.

Choose one and name it accordingly.

Avoid ambiguous fields.

---

## 2. Failure Information

Persist enough information to understand why a job failed.

A failed job should expose at least:

* status = `failed`;
* a human-readable error message;
* retry/attempt count;
* timestamps if needed to make behaviour understandable.

Do not persist stack traces or sensitive internal details directly for display unless clearly justified.

Before changing schema, show the migration and explain each field.

Avoid speculative fields for:

* worker identity;
* heartbeat;
* lease expiration;
* retry backoff;
* scheduling;
* dead-letter queues.

---

## 3. Worker Failure Behaviour

When processing throws unexpectedly, the worker should:

1. catch the error;
2. mark the job `failed`;
3. persist an appropriate error message;
4. leave already-valid database state coherent;
5. continue polling for other jobs.

The worker process should not terminate because one job failed.

Do not automatically requeue the job in this iteration unless explicitly justified and approved.

---

## 4. Transaction Boundaries

Failure handling must not leave partial findings/evidence behind.

Review the existing processing transaction.

Before implementation, explain:

* which writes happen in the same transaction;
* when a job becomes `complete`;
* what rolls back if persistence fails;
* how the final `failed` state is persisted after the failed transaction.

A likely shape is:

```text
claim job → running

try:
    analysis/persistence transaction
    → findings/evidence
    → complete

catch:
    separate failure update
    → failed + error
```

Do not silently assume a failed transaction can also persist the failure state inside itself after rollback.

Explain the exact behaviour.

---

## 5. Retry Action

Add a minimal retry action for failed jobs.

Conceptually:

```text
failed
  ↓
Retry
  ↓
queued
  ↓
worker claims
```

The retry action should:

* only accept jobs currently eligible for retry;
* enforce the maximum retry count server-side;
* clear or replace stale failure information as appropriate;
* not directly execute analysis;
* let the existing worker queue path do the work.

Do not create a second processing path specifically for retries.

---

## 6. Retry State

Retrying should reuse the same job rather than creating a new analysis job unless there is a compelling reason otherwise.

Before implementation, explain the tradeoff.

Prefer preserving the same job ID so the history is easy to follow.

Do not duplicate source events merely because the job is retried.

---

## 7. Existing Findings on Retry

Decide explicitly what should happen if a retry occurs after a partially successful or previously completed attempt.

For this iteration, retries should only be allowed from `failed`.

Before implementation, explain whether failed attempts can leave findings behind under the current transaction model.

Ideally they should not.

If the existing design already guarantees this, preserve it.

Do not add cleanup machinery unless necessary for correctness.

---

## 8. UI

The job detail page should clearly show:

* failed status;
* error message;
* attempt/retry count;
* Retry button when eligible;
* clear message when retry limit has been reached.

The UI must not be the only enforcement layer.

Server-side logic must decide whether retry is allowed.

Polling should continue to stop for `failed` until the user explicitly retries.

Once retried and returned to `queued`, normal polling resumes.

---

## 9. Creating a Reproducible Failure

Testing failure behaviour requires a deterministic way to make processing fail.

Do not add random failures.

Before implementation, propose the least invasive way to test failure behaviour.

Prefer:

* dependency injection;
* a test-only seam;
* controlled test data that naturally exercises an existing failure path.

Avoid adding a production UI button such as "Make this job fail".

Do not add deliberate production sleeps or random exceptions.

---

## 10. Retry Limit

Enforce a bounded retry policy.

Before implementation, propose:

* exact maximum;
* where the check lives;
* whether worker processing itself needs to know the maximum;
* what happens when the limit is reached.

Prefer central server-side enforcement.

The worker should generally process any job that is legitimately `queued`.

Do not introduce scheduled retry timing or backoff yet.

---

## 11. Concurrency

Retrying a job must not compromise the safe claiming mechanism from Iteration 04.

Once a failed job is changed back to `queued`, multiple workers must still be unable to claim it simultaneously.

Reuse the existing `FOR UPDATE SKIP LOCKED` claim path.

Do not create special retry locking.

---

## 12. Tests

### Existing tests

All previous tests must continue to pass.

Preserve the test-database safety guard in `vitest.config.mts` / current Vitest config:

**tests must refuse to run unless `DATABASE_URL` points exactly to `trace_lab_test`.**

### Failure tests

At minimum cover:

* processing failure marks job `failed`;
* error information is persisted;
* worker continues after one failed job;
* failed processing does not leave partial findings/evidence.

### Retry tests

At minimum cover:

* failed job can be requeued;
* retry increments the correct counter;
* retry clears stale failure state appropriately;
* retried job can be claimed by worker normally;
* retried job can later complete;
* non-failed jobs cannot be retried;
* retry limit is enforced server-side;
* job beyond retry limit cannot be requeued.

### Concurrency regression

Ensure existing safe claim behaviour still passes.

Use the real PostgreSQL test database for persistence/transaction/concurrency behaviour.

Do not mock PostgreSQL for those cases.

---

## 13. Manual Verification

After implementation, provide exact manual verification steps.

At minimum I should verify:

1. Next.js starts normally;
2. worker starts normally;
3. a deliberately failing test/dev job becomes `failed`;
4. failure message appears in the UI;
5. polling stops while failed;
6. Retry is available when allowed;
7. clicking Retry changes the job back to `queued`;
8. polling resumes;
9. worker claims the retried job normally;
10. successful retry ends as `complete`;
11. findings/evidence are correct after success;
12. retry counter is visible and correct;
13. retry limit prevents further retry;
14. two workers still cannot claim the same retried job;
15. browser/server/worker consoles contain no unexpected warnings or errors.

Do not introduce a permanent production-only mechanism merely to make manual failure testing easy.

If manual failure injection would require ugly production code, say so and keep the failure verification automated.

---

## Non-goals

Do not implement:

* automatic retries;
* retry backoff;
* scheduled retries;
* dead-letter queues;
* abandoned `running` job recovery;
* worker heartbeats;
* worker leases;
* timeouts;
* cancellation;
* progress percentages;
* Redis;
* BullMQ;
* Kafka;
* external queue infrastructure;
* notifications;
* additional analysis rules.

Those belong to later iterations.

---

## Architecture Constraint

Retry must reuse the existing architecture:

```text
Browser
   ↓
Next.js retry action
   ↓
PostgreSQL: failed → queued
   ↑
worker claims normally
   ↓
analysis
```

There must not be a separate "retry processor".

The queue remains PostgreSQL.

---

## Definition of Done

Iteration 06 is complete when:

* failures persist useful error information;
* failed jobs remain visible and inspectable;
* a failed job can be explicitly retried;
* retry uses the existing queue path;
* retry count/attempt count is persisted clearly;
* retry limit is enforced server-side;
* failed processing leaves no partial finding/evidence state;
* worker survives individual job failures;
* retried jobs preserve safe multi-worker claiming;
* relevant automated tests pass;
* existing behaviour remains intact;
* no automatic retry/backoff or abandoned-job recovery has been introduced.

---

## Before Implementation

Before changing code, inspect the current project and respond concisely with:

1. the proposed retry semantics;
2. whether the persisted counter should be named `attempt_count` or `retry_count`, and exactly what it counts;
3. the proposed retry limit;
4. the exact schema migration;
5. how worker failures will be persisted;
6. the transaction boundary around findings/evidence/completion;
7. how the failure state is written after a failed transaction;
8. how the retry action changes state back to `queued`;
9. how stale error information is handled on retry;
10. how retry eligibility is enforced server-side;
11. the cleanest deterministic failure-testing strategy;
12. confirmation that existing `FOR UPDATE SKIP LOCKED` claiming remains unchanged;
13. confirmation that the test-database safety guard remains unchanged;
14. the files expected to be created or modified.

Do not implement until the failure/retry model has been reviewed.
