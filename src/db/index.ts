import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema';

// Singleton stored on `global` so it survives Next.js hot-reloads in dev
// and is shared across all requests in the same Node.js process in production.
declare global {
  // eslint-disable-next-line no-var
  var __pgDb: ReturnType<typeof drizzle<typeof schema>> | undefined;
}

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Add it to your .env file and rebuild the container.',
    );
  }

  const client = postgres(url, {
    max:             5,
    connect_timeout: 30,
    // ⚠️  No idle_timeout — the default (0 = keep-alive) prevents the pool
    //     from dropping connections between Docker healthchecks (see
    //     productionmagic/CLAUDE.md for the outage this caused).
  });

  return drizzle(client, { schema });
}

// Lazy Proxy — `createDb()` is only called on the first actual query,
// not at import time. This lets `next build` run without DATABASE_URL.
export const db: ReturnType<typeof drizzle<typeof schema>> = new Proxy(
  {} as ReturnType<typeof drizzle<typeof schema>>,
  {
    get(_target, prop) {
      if (!global.__pgDb) {
        global.__pgDb = createDb();
      }
      return (global.__pgDb as any)[prop];
    },
  },
);
