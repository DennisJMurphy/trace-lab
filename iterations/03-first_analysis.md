# Iteration 03 — First Analysis

## Goal

Add TraceLab’s first deterministic analysis rule and generate traceable findings from stored events.

At the end of this iteration, a queued analysis job should be analyzable synchronously from the Next.js application, producing one or more persisted findings that can be traced back to the source events that caused them.

The complete path should be:

**Stored events → deterministic rule → finding → evidence links → UI**

Do not introduce background processing yet.

The purpose of this iteration is to understand the analysis model while everything still runs synchronously. A later iteration will deliberately move the same analysis into a separate worker.

## Scope

### 1. First analysis rule

Implement one simple deterministic rule:

**Repeated failed logins followed by a successful login for the same user.**

A reasonable first definition is:

* at least 5 `login_failed` events;
* for the same user;
* followed by a `login_success`;
* within a bounded time window.

Before implementing, propose the exact rule semantics, including:

1. how many failures are required;
2. how long the time window is;
3. whether host and/or source IP must also match;
4. whether unrelated events between failures and success are allowed;
5. how event ordering is determined.

Keep the rule deliberately simple and explainable.

Do not attempt probabilistic scoring or real-world threat detection.

### 2. Analysis trigger

Add a simple way to run analysis for a queued job from the job detail page.

For this iteration, synchronous execution is intentional.

A user action may trigger something conceptually like:

**Run analysis**

The analysis should:

1. load the job’s events;
2. evaluate the rule;
3. persist any findings and their evidence links;
4. update the job state appropriately;
5. return control to the UI.

Do not introduce a worker, queue, polling, or background process yet.

Before implementing, explain which Next.js mechanism you propose to use for triggering analysis and why.

### 3. Job state

Use explicit job-state transitions.

For this iteration, the expected successful flow is:

`queued → running → complete`

If analysis throws an unexpected error:

`queued → running → failed`

Do not implement retry behaviour yet.

Before changing schema or code, explain:

* where status transitions occur;
* what happens if analysis fails after the job has been marked `running`;
* whether an error message should be persisted now or deferred to a later iteration.

Do not over-design the state machine.

### 4. Findings schema

Extend the existing `findings` table only as necessary to represent the first rule.

A finding should contain enough information to explain:

* what was detected;
* which job produced it;
* which rule produced it;
* a human-readable description;
* when it was created.

Optional fields such as severity may be added if they are useful now, but avoid speculative fields such as confidence scores unless the current rule actually needs them.

Before modifying the schema, show the proposed migration and explain each field.

### 5. Evidence links

Implement explicit traceability between findings and source events.

A finding may be supported by multiple events, and an event may potentially support multiple findings.

Prefer a normalized relationship, likely through a join table such as:

`finding_events`

Before changing the schema, show the proposed migration and explain:

1. why the relationship is many-to-many;
2. how evidence ordering will be represented, if needed;
3. what foreign-key behaviour should occur when a finding, event, or job is deleted.

Do not duplicate full event payloads into the finding just to avoid a relationship.

### 6. Analysis module

Keep analysis logic separate from:

* React components;
* database queries where practical;
* Next.js transport concerns.

The first rule should be testable as a function using ordinary in-memory event data.

Prefer an interface that is simple enough to support additional rules later without introducing a framework or excessive abstraction.

Before implementing, propose the smallest useful shape for the analysis code.

Do not build a plugin system.

### 7. Ordering

Analysis depends on event order.

Define ordering explicitly rather than relying on database insertion order.

Use event timestamps unless there is a clear reason not to.

If two events have identical timestamps, propose a deterministic tie-breaker.

Explain the choice before implementation.

### 8. Persisting findings

Analysis should persist findings and evidence links as one coherent operation.

If persistence fails partway through, the database should not contain a partially-created finding with incomplete evidence.

Use a transaction where appropriate.

Do not implement retry/idempotency yet unless required to make the current behaviour correct.

For now, if running analysis twice on the same job would create duplicate findings, call that out explicitly. Do not solve it silently; duplicate-safe reprocessing is a learning goal for a later iteration.

### 9. Findings UI

Extend the job detail page to show findings after analysis.

A finding should display at least:

* rule/type;
* description;
* created time.

The user should be able to inspect the exact source events that support the finding.

A simple expandable section or nested table is sufficient.

Keep styling minimal.

The purpose is evidence traceability, not polished security-product UX.

### 10. No findings case

A job whose events do not match the rule should still complete successfully.

The UI should clearly show:

* analysis completed;
* no findings were generated.

“No finding” is a valid analysis result, not an error.

## Architecture constraints

* Next.js continues to own the UI and synchronous server-side application layer.
* PostgreSQL remains the source of truth.
* Analysis runs synchronously in this iteration.
* Do not introduce a background worker.
* Do not introduce Redis, BullMQ, Kafka, Docker, Elasticsearch, an ORM, or an external service.
* Do not add AI/LLM analysis.
* Do not introduce additional security rules unless required for testing the structure.
* Keep analysis logic independent enough that moving it to a worker later will not require rewriting the rule itself.

The important architectural boundary for this iteration is:

**transport/UI → analysis orchestration → analysis rule → persistence**

Keep those responsibilities understandable.

## Testing

Add automated tests for meaningful behaviour.

### Pure analysis tests

Test the rule without PostgreSQL.

At minimum cover:

* fewer than the required number of failures produces no finding;
* required failures followed by success produces a finding;
* failures outside the time window do not produce a finding;
* failures for different users are not combined incorrectly;
* event input order does not change the result if timestamps define the same sequence;
* unrelated events do not incorrectly affect the sequence.

### Integration tests

Use the dedicated test PostgreSQL database.

At minimum cover:

* analysis persists a finding for a matching job;
* evidence links point to the expected events;
* a non-matching job completes with zero findings;
* job status transitions to `complete` after successful analysis;
* an analysis failure produces the intended failed state, if failure behaviour is implemented in this iteration.

Maintain the existing guard that prevents destructive test operations against the development database.

Do not mock PostgreSQL for tests whose purpose is to verify transaction, relationship, or persistence behaviour.

## Manual verification

After implementation, tell me exactly how to verify the feature manually.

At minimum I should verify:

1. the application starts successfully;
2. an existing queued job with the example failed-login sequence can be opened;
3. clicking Run analysis changes the job to complete;
4. a finding appears;
5. the finding description is understandable;
6. the finding displays the exact source events that triggered it;
7. a dataset without a matching sequence completes with zero findings;
8. existing ingestion behaviour still works;
9. persisted findings survive an application restart;
10. the browser and server consoles contain no new warnings or errors.

## Non-goals

Do not implement:

* background workers;
* queues;
* progress reporting;
* retries;
* cancellation;
* duplicate-safe reprocessing;
* multiple analysis rules;
* confidence scoring;
* AI analysis;
* authentication;
* multi-tenancy;
* large-volume optimization.

Those belong to later iterations.

## Definition of Done

Iteration 03 is complete when:

* one deterministic login-analysis rule exists;
* the rule can be tested independently of the database;
* a queued job can be analyzed synchronously;
* job state transitions are explicit;
* matching analysis creates persisted findings;
* findings are linked to the exact source events that support them;
* non-matching analysis completes successfully with zero findings;
* findings and evidence are visible in the job UI;
* relevant unit and integration tests pass;
* existing Iteration 01 and 02 behaviour still works;
* no background-processing infrastructure has been introduced.

## Before implementation

Before changing code, inspect the current project and respond with:

1. the exact semantics of the first login-analysis rule;
2. the proposed findings/evidence schema migration;
3. the proposed analysis-module structure;
4. how event ordering will be made deterministic;
5. how job status transitions will work;
6. how findings and evidence will be persisted transactionally;
7. whether running analysis twice would currently create duplicates, and whether that should remain unsolved for this iteration;
8. the Next.js mechanism proposed for triggering synchronous analysis;
9. the files expected to be created or modified.

Do not implement until the rule semantics and schema migration have been reviewed.
