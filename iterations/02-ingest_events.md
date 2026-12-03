# Iteration 02 — Ingest Events

## Goal

Add the first real input flow to TraceLab.

At the end of this iteration, a user should be able to submit a small JSON dataset of security-style events through the Next.js application. The application should validate the input, create an analysis job, persist the events in PostgreSQL, and show the newly created job and its stored events.

The complete path should be:

**User input → validation → analysis job → persisted events → UI**

Do not implement analysis rules yet.

Do not implement background processing yet.

## Scope

### 1. Define the first event format

Introduce a deliberately small event schema suitable for the first few analysis rules.

For this iteration, support JSON input containing an array of events.

A reasonable initial shape is:

```json
[
  {
    "timestamp": "2026-08-27T10:00:00Z",
    "type": "login_failed",
    "user": "alice",
    "host": "workstation-01",
    "sourceIp": "192.0.2.10"
  }
]
```

Before changing the database schema or implementing validation, propose the exact event shape and explain:

1. which fields are required;
2. which fields are optional;
3. why each field exists;
4. which fields belong in dedicated database columns;
5. whether the original event should also be preserved as JSON.

Keep the format intentionally small.

Do not attempt to model a real SIEM event standard.

### 2. Event types

Support only a small explicit set of event types initially.

For example:

* `login_failed`
* `login_success`
* `network_connection`
* `account_created`
* `process_started`

The exact list may be adjusted before implementation.

Do not build a complex event-type hierarchy.

The important goal is to have enough variety for later deterministic analysis rules.

### 3. Validation

Validate submitted event data on the server before inserting it into PostgreSQL.

Use the project's existing validation/dependency choices where possible.

If a new dependency is proposed, follow the dependency rules in `CLAUDE.md` and ask before installing it.

Validation should reject at least:

* malformed JSON;
* input that is not an array;
* empty event arrays;
* missing required fields;
* invalid timestamps;
* unsupported event types.

Validation errors should be understandable to the user.

Do not silently discard invalid events.

For this iteration, treat the submitted dataset as atomic:

**if any event is invalid, persist none of the job or event data.**

### 4. Database changes

Extend the existing `events` table only as necessary to support this iteration.

Before modifying the schema:

1. show the proposed migration;
2. explain each added/changed column;
3. explain how events relate to `analysis_jobs`;
4. explain how the application will guarantee that a failed ingestion does not leave a partially-created job.

Do not modify the `findings` table unless there is a concrete requirement from this iteration.

The database should enforce important relationships where practical, rather than relying exclusively on application code.

### 5. Transactional ingestion

Creating the analysis job and inserting its events should behave as one logical operation.

If an event cannot be inserted, the database should not be left with:

* an empty analysis job;
* some but not all of the submitted events.

Use a PostgreSQL transaction for this behaviour.

Before implementing it, briefly explain how the transaction protects the ingestion operation.

This is an intentional learning objective for this iteration.

### 6. Ingestion UI

Add a simple UI for submitting event JSON.

A textarea is sufficient.

The page should provide:

* a JSON input area;
* a Submit/Create Analysis button;
* useful validation feedback;
* confirmation when ingestion succeeds.

A small example dataset may be shown or provided as initial/demo content if useful.

Keep styling minimal.

Do not add file upload or CSV support yet.

### 7. Job creation

A successful ingestion should create one new analysis job.

The job should initially have status:

`queued`

The job should be associated with all submitted events.

Do not start processing the job.

For now, `queued` simply means that the dataset has been accepted and is ready for future analysis.

### 8. Display stored events

Extend the existing job UI so that a user can inspect an analysis job and see its stored events.

The UI should make it possible to confirm:

* the job exists;
* the expected number of events was stored;
* important event fields were preserved.

This does not need to resemble a polished analyst interface yet.

A simple table or structured list is sufficient.

### 9. Preserve raw input where useful

Consider whether each event should retain its original submitted representation in a JSON/JSONB column in addition to normalized columns.

Do not automatically implement this.

Before doing so, explain the trade-off between:

* normalized/queryable columns;
* preserving the original raw event;
* duplicating some information.

For TraceLab, traceability back to source evidence is an important future requirement, so preserving source data may be useful.

## Architecture constraints

* Next.js continues to own the UI and server-side application layer.
* PostgreSQL remains the source of truth.
* Database access remains server-side.
* Do not introduce a separate backend service.
* Do not introduce a background worker.
* Do not introduce a job queue.
* Do not implement findings or detection rules.
* Do not introduce Redis, Kafka, Docker, Elasticsearch, or an ORM.
* Do not add abstractions for future event types unless the current implementation clearly benefits from them.

The ingestion logic should not live directly inside a React component.

Keep validation, persistence, and presentation concerns reasonably separate.

## Testing

Add automated tests for meaningful behaviour.

At minimum, cover:

* valid event input can be persisted;
* the job and its events are associated correctly;
* invalid input is rejected;
* malformed timestamps are rejected;
* unsupported event types are rejected;
* a failed ingestion does not leave partially-created database data.

Because these tests interact with PostgreSQL, be explicit about any test data cleanup strategy.

Do not silently introduce destructive test behaviour against development data.

If the current tests still use the development database, flag this before adding tests that delete or reset rows.

Do not start the development server for manual testing.

## Manual verification

After implementation, tell me exactly how to verify the feature manually.

At minimum I should verify:

1. the application starts successfully;
2. I can submit a valid JSON event dataset;
3. one new queued analysis job is created;
4. all submitted events appear under that job;
5. persisted data survives an application restart;
6. malformed JSON produces a useful error;
7. an invalid event prevents the entire dataset from being persisted;
8. existing Iteration 01 behaviour still works.

## Non-goals

Do not implement:

* CSV upload;
* drag-and-drop files;
* large-file streaming;
* asynchronous processing;
* security analysis;
* findings;
* progress tracking;
* retries;
* cancellation;
* authentication;
* multi-tenancy;
* real-world SIEM schemas;
* advanced security-domain logic.

Those belong to later iterations.

## Definition of Done

Iteration 02 is complete when:

* a user can submit a small JSON array of events;
* submitted data is validated server-side;
* valid submission creates one queued analysis job;
* all events are persisted and linked to that job;
* ingestion is transactional;
* invalid datasets persist nothing;
* stored events can be inspected in the UI;
* relevant automated tests pass;
* important schema and transaction choices are explained;
* no analysis or background-processing functionality has been introduced.

## Before implementation

Before changing code, inspect the existing Iteration 01 implementation and respond with:

1. the proposed event schema;
2. any database migration required;
3. the proposed validation approach;
4. whether raw source events should also be retained as JSON/JSONB, with your recommendation;
5. how transactional ingestion will work;
6. whether the current test database setup is safe for the new integration tests;
7. the files you expect to create or modify.

Do not implement until the proposed schema and migration have been reviewed.
