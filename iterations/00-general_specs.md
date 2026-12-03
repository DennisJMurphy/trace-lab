# TraceLab — General Specifications

## 1. Purpose

TraceLab is a small engineering lab for exploring the architecture and implementation of a security-analytics application.

The project has two goals:

1. Build a small but coherent full-stack application that ingests event data, analyses it, and presents findings to a human user.
2. Use the application to deliberately explore software-engineering concepts such as asynchronous processing, job state, retries, idempotency, cancellation, concurrency, service boundaries, data modelling, and failure handling.

This is a learning project as well as a working application.

The objective is not simply to produce working code. Important architectural decisions should remain understandable and inspectable.

## 2. Product Concept

TraceLab represents a simplified security-analysis workflow.

A user provides a collection of security-related events. TraceLab creates an analysis job, processes those events using deterministic analysis rules, and produces findings.

A finding should explain what was detected and allow the user to inspect the source events that caused it.

The core conceptual flow is:

**Event data → Analysis job → Processing → Findings → Evidence → Human interpretation**

For example, an input dataset might contain authentication events:

* failed login;
* failed login;
* failed login;
* failed login;
* failed login;
* successful login.

An analysis rule could identify this sequence as suspicious.

The resulting finding should not merely say:

> Suspicious authentication activity detected.

It should also allow the user to inspect the events that caused the finding.

Traceability between analysis results and source evidence is a core product principle.

## 3. Intended User

The conceptual user is a security analyst investigating a collection of events.

TraceLab does not need to model a real Security Operations Centre or reproduce an existing security product.

The user primarily needs to:

1. provide event data;
2. start an analysis;
3. see the state and progress of that analysis;
4. inspect findings;
5. understand why a finding was produced;
6. inspect the underlying evidence.

The application should favour clarity and inspectability over sophisticated presentation.

## 4. Core Domain Objects

### Analysis Job

An analysis job represents one analysis of a supplied event dataset.

Over the course of the project, a job is expected to have a lifecycle resembling:

`queued → running → complete`

with additional states or transitions for situations such as:

`failed`

and later:

`cancelled`

The exact state model should be developed when the relevant behaviour is implemented rather than fully designed in advance.

### Event

An event represents one piece of source data being analysed.

Examples might include:

* authentication attempt;
* process start;
* network connection;
* account creation;
* file access.

Events should retain enough of their original data to make later investigation possible.

### Finding

A finding represents something identified by an analysis rule.

A finding may eventually contain information such as:

* type;
* severity;
* description;
* confidence;
* analysis rule;
* supporting evidence.

The exact structure should evolve as the analysis functionality is implemented.

### Evidence

A finding must ultimately be traceable to one or more source events.

Evidence is therefore an important conceptual relationship between findings and events, even if that relationship is not implemented in the first database schema.

## 5. Technology Direction

The intended core stack is:

* Next.js
* React
* TypeScript in strict mode
* Node.js / TypeScript
* PostgreSQL

Next.js owns the web application, including the user interface and HTTP/server application layer.

PostgreSQL is the source of truth for persisted application state.

Asynchronous analysis will eventually run outside the normal HTTP request lifecycle in a separate Node.js/TypeScript worker.

The initial conceptual architecture is:

```text
┌─────────────────┐
│     Browser     │
│  React / Next   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    Next.js      │
│ Server / API    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   PostgreSQL    │
└────────▲────────┘
         │
         │
┌────────┴────────┐
│ Analysis Worker │
│   Node.js / TS  │
└─────────────────┘
```

This is a direction rather than a requirement to build all components immediately.

Architecture should emerge iteration by iteration.

## 6. Analysis

Initial analysis should use simple deterministic rules.

Example rules might include:

* repeated failed logins followed by a successful login;
* connection to an unusual port;
* creation of a privileged account;
* unusual sequences of events.

The first rules should deliberately be simple enough that their behaviour can be understood without specialist cybersecurity knowledge.

The purpose is initially to explore the engineering of analysis workflows rather than sophisticated threat detection.

Analysis logic should remain separate from presentation and transport concerns.

AI/LLM-based analysis is not required for the initial application.

It may be explored later if there is a specific reason to introduce it.

## 7. Asynchronous Processing

Analysis should eventually occur asynchronously.

Creating an analysis job should not require an HTTP request to remain open until all analysis is complete.

The project should deliberately explore:

* queued work;
* background processing;
* progress reporting;
* failure states;
* retries;
* duplicate processing;
* idempotency;
* cancellation;
* concurrent workers;
* recovery after worker failure.

These behaviours should be introduced incrementally.

Do not introduce infrastructure to solve these problems before the problem itself has been encountered and understood.

For example, the first background-worker implementation may use PostgreSQL directly rather than immediately introducing a dedicated message queue.

## 8. Reliability and Failure

Failure behaviour is part of the application design, not an afterthought.

As the project develops, it should answer questions such as:

* What happens if analysis fails halfway through?
* What state does the job enter?
* Can the job safely be retried?
* Can retrying create duplicate findings?
* What happens if the worker process disappears?
* What happens if two workers attempt to claim the same job?
* What does cancellation mean if some work has already completed?
* Which partial results should remain visible?

These questions should be addressed when the corresponding behaviour is introduced.

## 9. Security

TraceLab deals with security-themed data, but it is not initially intended to be a production security system.

Basic software-security practices still apply:

* no secrets in source code;
* database credentials in environment configuration;
* validate untrusted input;
* do not expose database access directly to the browser;
* avoid unnecessary exposure of internal errors;
* keep dependencies deliberate and minimal.

Authentication, authorization, organizations, and tenant isolation may be explored in later iterations.

They are not required for the initial application.

## 10. Testing

Automated tests should be added where they provide meaningful confidence in behaviour.

Testing should become particularly important for:

* analysis rules;
* job-state transitions;
* retry behaviour;
* idempotency;
* cancellation;
* concurrency behaviour;
* data isolation if multi-tenancy is introduced.

Manual testing remains useful for verifying the complete application flow and UI behaviour.

Tests should verify behaviour rather than implementation details where practical.

## 11. Non-Goals

TraceLab is not intended to become:

* a production SIEM;
* a commercial cybersecurity product;
* an enterprise-scale ingestion platform;
* a demonstration of as many technologies as possible;
* an excuse to introduce infrastructure without a concrete need.

In particular, technologies such as Redis, Kafka, Kubernetes, Elasticsearch, dedicated queue systems, microservices, or cloud infrastructure should not be introduced merely because they are common in production security systems.

They may be introduced later when doing so answers a specific engineering question.

## 12. Engineering Principles

### Prefer boring solutions

Use the simplest implementation that clearly solves the current problem.

### Complexity must earn its place

Do not add architecture for hypothetical future scale.

When the simple implementation develops a concrete limitation, that limitation becomes an opportunity to understand and introduce a better solution.

### Preserve boundaries

Keep UI, transport, persistence, and analysis concerns reasonably separate.

Do not create abstraction layers merely for the sake of having abstraction layers.

### Preserve evidence

Analysis results should remain traceable to the source data that produced them.

### Make state explicit

Important application states and transitions should be represented deliberately rather than emerging accidentally from implementation details.

### Make failure visible

Failures should be represented and understandable rather than silently swallowed.

### Understand before abstracting

When an architectural problem appears, understand the simple version of the problem before hiding it behind a library or framework.

## 13. Iteration Strategy

TraceLab should be developed through small, independently understandable iterations.

The expected progression is approximately:

1. Next.js + PostgreSQL skeleton
2. Event ingestion
3. First deterministic analysis rule and traceable finding
4. Separate background worker
5. Job progress
6. Failure and retry
7. Idempotent processing
8. Cancellation
9. Analyst-oriented findings UI
10. Additional analysis rules

Possible later experiments include:

* dedicated job queues;
* multiple workers and concurrency;
* Python or Go analysis services;
* authentication and authorization;
* tenant isolation;
* Docker/containerization;
* structured logging and observability;
* performance testing;
* AI-assisted analysis or summarization.

This roadmap is intentionally provisional.

Later iterations should be changed if earlier implementation work reveals a more useful engineering question.

## 14. Definition of Project Success

TraceLab is successful if:

* it works as a coherent small application;
* event data can be analysed and findings inspected;
* findings can be traced back to evidence;
* asynchronous work and its failure modes are handled deliberately;
* architectural complexity can be explained in terms of problems it solves;
* each major design decision is understandable;
* the project provides practical experience with engineering concepts that are difficult to learn from descriptions alone.

The project does not need to be large, feature-complete, or production-ready to succeed.

A small system whose behaviour and architecture are well understood is preferable to a sophisticated system assembled without understanding why its pieces exist.
