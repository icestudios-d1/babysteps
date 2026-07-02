/**
 * Standalone DB migration runner — executed by Docker before starting the server.
 * Plain ESM so it runs directly with `node migrate.mjs` without transpilation.
 * Requires: postgres, drizzle-orm (present in .next/standalone/node_modules)
 */
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { drizzle }  from 'drizzle-orm/postgres-js';
import postgres     from 'postgres';
import path         from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) { console.error('[migrate] DATABASE_URL is not set'); process.exit(1); }

// Auto-create target database (idempotent)
const url  = new URL(dbUrl);
const name = url.pathname.replace(/^\//, '');
url.pathname = '/postgres';

// postgres.js connection errors (bad host, auth failure) don't always populate
// .message — print .code and the raw error too so failures are diagnosable.
const describe = e => `${e.code ?? ''} ${e.message ?? ''}`.trim() || String(e);

const admin = postgres(url.toString(), { max: 1 });
try {
  await admin.unsafe(`CREATE DATABASE "${name}"`);
  console.log(`[migrate] Database "${name}" created.`);
} catch (e) {
  if (!e.message?.includes('already exists')) console.warn('[migrate] DB warn:', describe(e));
}
await admin.end();

// Apply pending migrations (retries for slow postgres starts)
let retries = 10;
while (retries-- > 0) {
  try {
    const sql = postgres(dbUrl, { max: 1 });
    const db  = drizzle(sql);
    await migrate(db, { migrationsFolder: path.join(__dirname, 'drizzle') });
    await sql.end();
    console.log('[migrate] Migrations applied.');
    process.exit(0);
  } catch (e) {
    if (retries === 0) { console.error('[migrate] Failed:', describe(e)); process.exit(1); }
    console.warn(`[migrate] Not ready (${describe(e)}), retrying (${retries} left)…`);
    await new Promise(r => setTimeout(r, 3000));
  }
}
