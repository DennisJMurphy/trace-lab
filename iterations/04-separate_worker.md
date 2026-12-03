# Iteration 04 — Separate Worker

## Goal

Move TraceLab’s analysis execution out of the Next.js request path and into a separate Node.js/TypeScript worker process.

At the end of this iteration:

* Next.js should create/queue analysis work;
* the worker should discover queued jobs from PostgreSQL;
* the worker should execute the existing deterministic analysis logic;
* findings/evidence should still be persisted exactly as before;
* the UI should reflect job state after the worker processes it.

The core learning goal is to understand the difference between:

**request-bound work**

and

**background work performed by another process**

Do not introduce Redis, BullMQ, Kafka, or another external queue yet.

PostgreSQL should act as the first job queue.

---

## Starting Point

Iteration 03 already has:

* persisted analysis jobs;
* deterministic analysis logic;
* findings;
* evidence links;
* job statuses;
* synchronous analysis triggered from Next.js.

Preserve that analysis logic.

The important architectural change is:

```text
Before:

Next.js request
    ↓
analysis
    ↓
PostgreSQL


After:

Next.js
    ↓
marks work queued
    ↓
PostgreSQL
    ↑
worker discovers job
    ↓
analysis
    ↓
PostgreSQL
```

The analysis rule itself should not need to know whether it is being run by Next.js or by the worker.

---

## 1. Worker Process

Add a separate Node.js/TypeScript worker entry point.

It should run independently from the Next.js development server.

A command such as:

```text
npm run worker
```

should start it.

Before implementation, propose:

1. where the worker code will live;
2. how it will be executed in development;
3. whether an additional runtime/development dependency is required;
4. how it will reuse existing database and analysis modules.

Do not add a new framework simply to create the worker.

Prefer ordinary TypeScript and existing project dependencies where practical.

---

## 2. How the Worker Finds Work

Use PostgreSQL as the job queue.

The worker should find analysis jobs whose status indicates they are ready to process.

For this iteration, simple polling is acceptable.

Before implementation, propose:

* how often the worker polls;
* what SQL identifies the next job;
* how jobs are ordered;
* how the worker avoids repeatedly selecting completed jobs.

Keep this deliberately simple.

Do not introduce:

* LISTEN/NOTIFY unless clearly justified;
* Redis;
* BullMQ;
* Kafka;
* external job services.

Polling PostgreSQL is sufficient for this iteration.

---

## 3. Claiming a Job Safely

This is the main concurrency concept for this iteration.

The worker must not simply:

1. SELECT a queued job;
2. later UPDATE it to running;

if that allows two worker processes to select the same job.

Design a safe way for a worker to **claim** one queued job.

Use PostgreSQL transaction/locking behaviour.

Before implementation, explain the proposed approach and the relevant SQL concept.

A likely approach may involve:

* transaction;
* row locking;
* `FOR UPDATE`;
* possibly `SKIP LOCKED`;
* updating the selected job to `running` as part of the claim.

Do not use a distributed-locking library.

The implementation should make it possible to start two workers without both processing the same job.

---

## 4. Job Lifecycle

The expected successful lifecycle remains:

```text
queued → running → complete
```

On unexpected analysis failure:

```text
queued → running → failed
```

The worker owns these transitions once a job has been queued.

Next.js should no longer perform the actual analysis.

Before implementation, explain:

* which process sets each state;
* what happens when no jobs are available;
* what happens when analysis throws;
* whether the worker continues processing later jobs after one job fails.

For this iteration, the worker should normally remain alive after an individual job failure.

Do not implement retries yet.

---

## 5. Triggering Analysis from the UI

The job detail page should still give the user a way to request analysis.

However, the action should now only queue the job.

It must not execute the rule synchronously.

Conceptually:

```text
Run analysis
    ↓
job becomes queued / available for worker
    ↓
request returns
```

The worker later performs the analysis.

If jobs already begin life in `queued`, explain whether the UI needs an explicit trigger at all or whether ingestion itself should constitute queueing.

Do not silently redesign the workflow.

Present the smallest coherent option before implementation.

---

## 6. Existing Analysis Logic

Reuse the Iteration 03 deterministic analysis module.

Do not duplicate the rule inside the worker.

The worker should orchestrate:

1. claim job;
2. load events;
3. run existing analysis logic;
4. persist findings/evidence;
5. update status.

Keep these responsibilities distinct.

If moving analysis into the worker reveals coupling between the current analysis module and Next.js, refactor only what is necessary to remove that coupling.

Do not perform unrelated refactors.

---

## 7. Database Connections

Next.js and the worker are separate processes.

Each will therefore have its own PostgreSQL client/pool lifecycle.

Before implementation, explain:

* how the worker gets `DATABASE_URL`;
* whether existing DB helper code can be reused;
* how the worker connection is opened and closed;
* what happens if the database connection temporarily fails.

Do not implement sophisticated reconnection infrastructure unless required for basic correctness.

---

## 8. Polling Behaviour

The worker should not spin continuously at 100% CPU when no jobs exist.

Use a small delay between empty polls.

Keep this simple.

A value around 1 second is acceptable for development unless there is a reason to choose otherwise.

The worker should be stoppable normally with Ctrl+C.

Graceful shutdown can be minimal in this iteration.

---

## 9. Concurrency Demonstration

The implementation should support running two worker processes at once.

For example, in separate terminals:

```text
npm run worker
npm run worker
```

If multiple queued jobs exist, both workers may process different jobs.

They must not both process the same job.

This should be demonstrable through logs and persisted results.

The purpose is to make database-backed work claiming tangible.

---

## 10. Logging

Add minimal worker logging so its behaviour is visible during development.

Useful messages include:

* worker started;
* claimed job ID;
* completed job ID;
* failed job ID;
* no need to log every empty poll.

Avoid introducing a logging framework.

`console.log` / `console.error` is sufficient.

---

## 11. Tests

### Existing tests

All Iteration 01–03 tests must continue to pass.

The dedicated `trace_lab_test` database and the Vitest safety guard must remain in place.

### Worker / queue integration tests

Add tests for the job-claiming behaviour.

At minimum cover:

* a queued job can be claimed;
* claiming changes it to `running`;
* completed or failed jobs are not claimable;
* no queued job returns no work;
* two concurrent claim attempts do not claim the same job.

Use the real test PostgreSQL database for concurrency/locking behaviour.

Do not mock PostgreSQL for these tests.

### Analysis execution

Test that processing a claimed job:

* generates the expected finding;
* persists evidence;
* ends with `complete`.

A processing failure should result in `failed` if this can be tested cleanly without adding production-only test hooks.

Do not create artificial production behaviour merely to force a failure test.

---

## 12. Manual Verification

After implementation, provide exact manual verification steps.

At minimum I should be able to verify:

1. Next.js starts normally;
2. the worker starts independently;
3. ingestion still creates jobs correctly;
4. requesting analysis returns without performing analysis in the browser request;
5. the worker logs that it claimed the job;
6. the job becomes `running`;
7. the worker produces the expected finding/evidence;
8. the job becomes `complete`;
9. a no-finding job also completes correctly;
10. stopping the worker leaves queued jobs waiting safely;
11. restarting the worker causes waiting jobs to be processed;
12. two workers can run simultaneously without processing the same job;
13. findings are not duplicated because of two workers claiming the same job;
14. browser/server/worker consoles contain no unexpected warnings or errors.

---

## Non-goals

Do not implement:

* Redis;
* BullMQ;
* Kafka;
* external queue infrastructure;
* retries;
* retry backoff;
* cancellation;
* progress percentage;
* job timeouts;
* dead-letter queues;
* scheduled jobs;
* worker orchestration;
* Docker;
* Kubernetes;
* horizontal scaling infrastructure;
* heartbeats;
* automatic recovery of abandoned `running` jobs;
* AI analysis;
* additional security rules.

These belong to later iterations.

In particular:

**do not solve worker-crash recovery yet.**

If a worker crashes after claiming a job, that job may remain `running`.

Call this limitation out explicitly.

A later iteration will deal with failure recovery.

---

## Architecture Constraint

The intended architecture after this iteration is:

```text
Browser
   ↓
Next.js
   ↓
PostgreSQL
   ↑
Node/TS worker
   ↓
analysis module
   ↓
PostgreSQL
```

PostgreSQL is both:

* application persistence;
* the first queue/co-ordination mechanism.

This is intentional.

The purpose is to understand the underlying transaction and concurrency semantics before introducing a dedicated queue product.

---

## Definition of Done

Iteration 04 is complete when:

* analysis no longer runs inside the Next.js request;
* a separate Node/TypeScript worker exists;
* the worker discovers queued jobs through PostgreSQL;
* jobs are claimed atomically/safely;
* multiple workers cannot claim the same job;
* existing deterministic analysis logic is reused;
* findings/evidence are persisted correctly;
* job state transitions are worker-owned;
* individual processing failures do not kill the worker;
* PostgreSQL-backed concurrency behaviour has integration tests;
* existing tests still pass;
* manual testing with two worker processes succeeds;
* no external queue infrastructure has been introduced.

---

## Before Implementation

Before changing code, inspect the current project and respond concisely with:

1. the proposed worker file/module structure;
2. how the worker will be run locally;
3. the exact PostgreSQL job-claiming strategy;
4. the transaction boundary for claiming a job;
5. whether `FOR UPDATE` and/or `SKIP LOCKED` should be used and why;
6. how Next.js will now request/queue analysis without executing it;
7. how the existing Iteration 03 analysis code will be reused;
8. how the worker loop and empty-poll delay will work;
9. how individual job failures are handled without terminating the worker;
10. the concurrency tests that will prove two workers cannot claim the same job;
11. any dependency addition required;
12. the files expected to be created or modified.

Do not implement until the worker/claiming approach has been reviewed.
