# Iteration 05 — Progress

## Goal

Make background analysis progress visible to the user while a worker processes a job.

At the end of this iteration, the job detail page should update automatically while a job is `queued` or `running`, and should show meaningful progress until the job reaches `complete` or `failed`.

The core learning goal is:

**How does a UI observe state that is changing in another process?**

Use PostgreSQL as the source of truth and simple client polling.

Do not introduce WebSockets, Server-Sent Events, Redis, or another realtime system.

---

## Starting Point

Iteration 04 introduced:

```text
Browser
   ↓
Next.js
   ↓
PostgreSQL
   ↑
worker
```

The worker can change a job from:

```text
queued → running → complete
```

without the browser knowing that anything changed.

Currently, manually refreshing the job page reveals the new state.

Iteration 05 should remove that need.

---

## 1. Define Useful Progress

Do not add an arbitrary animated progress bar.

Progress should represent actual worker state.

Before implementation, inspect the current analysis pipeline and propose the smallest meaningful progress model.

Possible information might include:

* job status;
* current processing stage;
* number of events processed;
* total events;
* completion percentage derived from real work.

Do not persist multiple forms of the same information unless necessary.

If the current analysis is too fast/simple for granular event-by-event progress to be meaningful, say so and propose a deliberately simple staged model instead.

---

## 2. Database Representation

Add only the fields necessary to represent useful progress.

Before changing the schema:

* show the migration;
* explain each proposed field;
* explain which process owns each field;
* explain when each value changes.

Avoid speculative fields for future retries, cancellation, worker identity, heartbeats, scheduling, etc.

Progress belongs to the current iteration only.

---

## 3. Worker Progress Updates

The worker owns analysis progress.

It should update persisted progress at meaningful points during processing.

Do not write to PostgreSQL for every tiny operation merely to make the progress indicator look busy.

Before implementation, explain:

* when progress is first initialized;
* when it changes;
* when it reaches completion;
* what progress looks like for a job that generates no findings;
* what remains stored if the job fails.

The database remains the authoritative state.

---

## 4. Reading Progress

Next.js should expose the current persisted job/progress state to the job detail UI.

Reuse the existing application structure where practical.

Do not make the browser connect directly to PostgreSQL.

Do not introduce a second state store.

---

## 5. UI Polling

While a job is in a non-terminal state:

```text
queued
running
```

the browser should periodically request fresh state.

Once the job becomes:

```text
complete
failed
```

polling should stop.

A simple interval around 1–2 seconds is sufficient for this project.

Before implementation, propose the smallest Next.js/React approach.

Using a small Client Component and `router.refresh()` is acceptable if it fits the current page architecture.

Do not add a data-fetching/realtime library solely for polling.

---

## 6. Server vs Client Responsibilities

Keep the existing job detail page server-rendered where practical.

If a Client Component is needed for polling, keep it small.

Conceptually:

```text
Server Component
    ↓
renders current DB state

small Client Component
    ↓
waits
    ↓
router.refresh()
    ↓
Server Component fetches current DB state again
```

Do not convert the entire job page to a Client Component just to implement polling.

---

## 7. Progress UI

Display progress clearly but minimally.

At minimum show:

* current status;
* progress information while running;
* completed state;
* failed state.

A simple textual display is sufficient.

For example:

```text
Status: running
Progress: 4 / 7 events
```

or, if staged progress is more truthful:

```text
Status: running
Stage: analyzing events
```

A progress bar may be added only if its value represents real progress.

Avoid decorative fake progress.

---

## 8. Fast Jobs

The current analysis may finish faster than the polling interval.

That is fine.

The UI may legitimately transition visually from:

```text
queued → complete
```

without ever displaying `running`.

Do not artificially slow production analysis just so the UI can display progress.

If a delay is useful for manual demonstration, propose a test/development-only method that does not alter normal production behaviour.

Do not add sleeps to the actual analysis algorithm merely for appearance.

---

## 9. Failure State

If the worker marks a job `failed`, polling should stop.

The UI should clearly display that the job failed.

If Iteration 03/04 already persists an error message, display it appropriately.

Do not implement:

* retry;
* retry buttons;
* backoff;
* recovery;
* requeueing.

Those belong to the next reliability iterations.

---

## 10. Multiple Browser Sessions

Progress state lives in PostgreSQL, not in browser-local state.

Therefore two browser tabs viewing the same job should eventually show the same persisted state.

No cross-tab synchronization mechanism is required beyond normal polling.

---

## 11. Tests

### Existing tests

All previous tests must continue to pass.

Preserve the test-database safety guard in `vitest.config.ts`:

**tests must refuse to run unless the database name from `DATABASE_URL` is exactly `trace_lab_test`.**

### Progress persistence tests

Test meaningful server/worker behaviour, including:

* progress is initialized correctly;
* worker progress updates are persisted;
* successful processing ends in the correct terminal state/progress;
* no-finding analysis still completes correctly;
* failed jobs retain a coherent progress/status state if failure behaviour is already testable.

Use the real test PostgreSQL database where persistence behaviour matters.

### UI polling tests

Do not introduce a large browser-testing framework solely for this iteration.

Test polling logic at the smallest useful level if practical.

Manual verification is acceptable for browser timing behaviour if automated testing would require disproportionate new infrastructure.

---

## 12. Manual Verification

After implementation, provide exact manual verification steps.

At minimum I should verify:

1. Next.js starts normally;
2. the worker starts independently;
3. ingesting events creates a queued job;
4. opening the job detail page shows the current status;
5. the page updates automatically without a manual browser refresh;
6. polling occurs only while the job is queued/running;
7. progress displayed corresponds to persisted worker state;
8. the page eventually shows `complete`;
9. findings appear after completion without manual refresh;
10. a no-finding job completes normally;
11. a failed job stops polling and displays failure if practical to test;
12. two open browser tabs eventually show the same state;
13. existing worker concurrency behaviour still works;
14. browser/server/worker consoles contain no unexpected warnings or errors.

---

## Non-goals

Do not implement:

* WebSockets;
* Server-Sent Events;
* Redis;
* pub/sub;
* LISTEN/NOTIFY;
* realtime frameworks;
* retries;
* retry backoff;
* cancellation;
* abandoned-job recovery;
* worker heartbeats;
* worker identity;
* queue dashboards;
* notifications;
* additional analysis rules.

Do not turn this into a general realtime architecture.

Polling is intentional.

---

## Architecture Constraint

The intended data flow is:

```text
worker
   ↓
writes progress
   ↓
PostgreSQL
   ↑
Next.js reads
   ↑
browser periodically refreshes
```

There should be one authoritative copy of progress: **the database**.

The browser observes progress; it does not own it.

---

## Definition of Done

Iteration 05 is complete when:

* background progress has a minimal, meaningful representation;
* the worker persists that progress;
* the job detail UI displays it;
* the browser automatically refreshes while work is active;
* polling stops for terminal states;
* findings appear after worker completion without manual refresh;
* progress is derived from actual worker state rather than fake animation;
* existing worker/concurrency behaviour remains intact;
* the test database safety guard remains intact;
* no realtime infrastructure has been introduced.

---

## Before Implementation

Before changing code, inspect the current project and respond concisely with:

1. whether event-count progress is genuinely meaningful for the current analysis implementation or whether staged progress is more accurate;
2. the minimal progress model you recommend;
3. the exact schema migration, if one is required;
4. which process owns and updates each progress value;
5. at what points the worker will persist progress;
6. the proposed polling mechanism in Next.js/React;
7. how polling starts and stops;
8. how findings become visible after completion;
9. how fast-running jobs will behave;
10. what automated tests are worthwhile and what should remain manual;
11. confirmation that the existing `trace_lab_test` database safety guard remains unchanged;
12. the files expected to be created or modified.

Do not implement until the progress model has been reviewed.
