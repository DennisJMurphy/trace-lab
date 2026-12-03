import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // loadEnv loads files in priority order: .env → .env.local → .env.{mode} → .env.{mode}.local
  // When running tests (mode='test'), .env.test.local overrides .env.local, so
  // DATABASE_URL in .env.test.local points at the test database instead of development.
  const env = loadEnv(mode, process.cwd(), '');

  if (mode === 'test') {
    const databaseUrl = env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        'DATABASE_URL is not set in .env.test.local. Please create that file and set DATABASE_URL to point at the test database.'
      );
    }
    const databaseName = databaseUrl.split('/').pop();
    if (databaseName !== 'trace_lab_test') {
      throw new Error(
        `DATABASE_URL in .env.test.local points at the wrong database: ${databaseName}. It must point at trace_lab_test.`
      );
    }
  }
  return {
    test: {
      environment: 'node',
      // Test files share a PostgreSQL database; parallel file execution causes
      // flaky interference between tests. Run files sequentially.
      fileParallelism: false,
      env: {
        DATABASE_URL: env.DATABASE_URL,
      },
    },
  };
});
