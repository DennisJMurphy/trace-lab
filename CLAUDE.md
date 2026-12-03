@AGENTS.md

# TraceLab

TraceLab is a small security-analytics engineering lab. Its purpose is both to
build a working application and to explore backend/system-design concepts
deliberately.

## Stack

- Next.js 16 with React and TypeScript
- TypeScript strict mode
- Node.js / TypeScript
- PostgreSQL
- Keep the stack small. Do not introduce infrastructure unless the current
  iteration requires it.

## Hard Rules

- Never install, remove, or upgrade a dependency without asking first.
- Never modify the database schema without first showing the proposed migration.
- Environment variables belong in `.env` files and must never be hardcoded.
- Never put secrets or credentials in source code.
- Do not make unrelated refactors while implementing a task.
- Prefer the smallest implementation that satisfies the current iteration.
- Do not introduce Redis, queues, ORMs, Docker, external services, or additional
  frameworks simply because they would be appropriate in a larger production
  system. Introduce them only when we deliberately decide to explore them.

## Architecture

- Next.js owns the web UI and HTTP/API layer.
- Background analysis will eventually run in a separate Node/TypeScript worker.
- PostgreSQL is the source of truth for persisted application state.
- Keep analysis logic separate from UI and transport concerns.
- Preserve traceability: findings should ultimately be traceable to the source
  events that produced them.

## Working Method

- Work on one iteration at a time.
- Before implementing an iteration, briefly explain:
  1. what will change,
  2. which files/components are involved,
  3. any architectural decision being made.
- If there are multiple reasonable architectural approaches, stop and present
  the trade-offs rather than silently choosing the most sophisticated one.
- Do not implement features from future iterations unless they are necessary
  for the current one.
- Prefer clear, boring code over clever abstractions.
- Do not create abstractions for hypothetical future requirements.

## Learning

- This is an engineering learning project, not just a code-generation project.
- Call out important concepts when they arise naturally, especially around:
  asynchronous processing, concurrency, transactions, retries, idempotency,
  cancellation, state machines, service boundaries, and failure handling.
- Do not hide these concepts behind a library without explaining what problem
  the library is solving.
- When a design choice has meaningful consequences, explain them before
  implementation.

## Testing

- Add or update appropriate automated tests for implemented behaviour.
- Do not start the development server or application after making changes;
  leave interactive/manual testing to me.
- Tell me exactly what I should manually verify after each iteration.