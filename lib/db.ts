import postgres from 'postgres';

// postgres() creates a connection pool (default: 10 connections).
//
// Two things worth knowing here:
//
// 1. POOLING: Unlike a raw TCP connection, this pool keeps several
//    connections open and lends them out for each query. You never call
//    connect()/release() manually — postgres.js manages the lifecycle.
//
// 2. HMR GUARD: Next.js dev mode re-evaluates every module on each code
//    change. Without storing the pool on globalThis, each hot-reload would
//    open a new pool of 10 connections, quickly exhausting PostgreSQL's
//    connection limit. In production the module is evaluated once, so the
//    guard is harmless but unnecessary.

const globalForDb = globalThis as unknown as {
  db: ReturnType<typeof postgres> | undefined;
};

const db = globalForDb.db ?? postgres(process.env.DATABASE_URL!);

if (process.env.NODE_ENV !== 'production') {
  globalForDb.db = db;
}
export default db;
