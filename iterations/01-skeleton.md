# Iteration 01 — Next.js + PostgreSQL Skeleton

## Goal

Set up the basic TraceLab application structure with PostgreSQL persistence and prove that the Next.js app can successfully write data to and read data from the database.

At the end of this iteration, the application should have one simple page that demonstrates the complete path:

**Next.js UI → server-side application code → PostgreSQL → Next.js UI**

Do not implement security-event ingestion, analysis logic, background processing, queues, retries, authentication, or other future features yet.

## Scope

### 1. PostgreSQL setup

Add PostgreSQL support to the existing Next.js application.

Use environment variables for all database configuration.

Do not hardcode database credentials or connection details.

Before installing any new dependency, show me:

1. Which dependency you propose to install.
2. Why it is needed.
3. Whether Next.js or Node already provides an adequate alternative.

Do not install anything until I approve it.

### 2. Initial database schema

Create the initial schema for these three tables:

* `analysis_jobs`
* `events`
* `findings`

Before applying or creating the schema, show me the proposed SQL/migration and briefly explain the relationships between the tables.

For this iteration, keep the schema minimal. Only include fields we clearly need now or that establish the basic relationships.

The intended conceptual model is:

* An `analysis_job` represents one submitted analysis.
* An `event` belongs to an analysis job.
* A `finding` belongs to an analysis job.
* Later, findings will also need to be traceable to the events that produced them, but do not build that relationship unless it is necessary for this iteration.

Avoid designing for hypothetical future requirements.

### 3. Database access

Create a small, clear database-access layer rather than scattering SQL/database connection code throughout UI components.

Keep the implementation simple.

The application should be able to:

* create a test analysis job;
* retrieve analysis jobs from PostgreSQL.

Use server-side code for database access. The browser must not connect directly to PostgreSQL.

### 4. Proof-of-connection page

Create one simple page for validating the full application/database path.

The page should:

* display existing analysis jobs from PostgreSQL;
* provide a simple way to create a new test analysis job;
* refresh or otherwise show the newly created record after creation.

This is an engineering proof page, not a finished product UI.

Keep styling minimal.

A test job may use placeholder values such as:

* name: `Test analysis`
* status: `queued`

Do not add event-upload functionality yet.

### 5. Job status

For now, support only the basic status required for the demonstration.

Prefer a small explicit set such as:

* `queued`
* `running`
* `complete`
* `failed`

It is acceptable if only `queued` is used in this iteration.

Do not implement status transitions yet.

## Architecture constraints

* Next.js owns the UI and HTTP/server application layer.
* PostgreSQL is the source of truth for persisted application state.
* Database access must remain server-side.
* Do not introduce a separate backend service yet.
* Do not introduce a background worker yet.
* Do not introduce Redis, BullMQ, Kafka, Docker, an ORM, authentication, or external services unless I explicitly approve them.
* Prefer direct, understandable code over abstractions intended for future scale.

If there are multiple reasonable ways to implement the database interaction—for example Server Actions, Route Handlers, or another Next.js mechanism—briefly explain the options and recommend one before implementing it.

## Testing

Add appropriate automated tests where they provide meaningful value.

Do not start the development server or application for manual testing.

After implementation, tell me exactly what I should manually verify.

At minimum, manual verification should confirm that:

1. the application starts successfully;
2. the page can read analysis jobs from PostgreSQL;
3. creating a test job writes a real row to PostgreSQL;
4. the newly created job appears in the UI;
5. restarting the application does not lose the stored job.

## Definition of Done

Iteration 01 is complete when:

* the Next.js application can connect to PostgreSQL;
* the initial schema for `analysis_jobs`, `events`, and `findings` exists;
* database configuration comes from environment variables;
* one page reads persisted analysis jobs;
* the page can create a test analysis job;
* the data survives an application restart;
* no future analysis functionality has been implemented;
* relevant tests pass;
* the implementation and important architectural choices are explained clearly.

## Before implementation

Before changing code, first inspect the existing project and respond with:

1. your proposed approach;
2. any dependency you want to add;
3. the proposed database schema/migration;
4. which Next.js mechanism you recommend for creating the test job and why;
5. the files you expect to create or modify.

Wait for approval before installing dependencies or changing the database schema.
