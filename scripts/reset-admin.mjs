#!/usr/bin/env node
/**
 * BabySteps — Emergency Admin Password Reset
 * ──────────────────────────────────────────
 * Run when the admin account is locked out:
 *
 *   docker exec babysteps-babysteps-1 \
 *     node /app/scripts/reset-admin.mjs <email> <new-password>
 *
 * Hashes with bcrypt, updates password_hash, and re-promotes the account to
 * admin. Requirements: run from /app (default in the container) so bcryptjs
 * and postgres resolve from ./node_modules.
 */

import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const bcrypt   = require('bcryptjs');
const postgres = require('postgres');

const [,, email, newPassword] = process.argv;

if (!email || !newPassword) {
  console.error('\n❌  Usage: node reset-admin.mjs <email> <new-password>\n');
  process.exit(1);
}
if (!email.includes('@')) {
  console.error('\n❌  Email address looks invalid.\n');
  process.exit(1);
}
if (newPassword.length < 8) {
  console.error('\n❌  Password must be at least 8 characters.\n');
  process.exit(1);
}

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('\n❌  DATABASE_URL is not set. Run this inside the container.\n');
  process.exit(1);
}

console.log(`\n🔑  Resetting password for: ${email}`);

const sql = postgres(dbUrl, { max: 1 });

try {
  const hash = await bcrypt.hash(newPassword, 12);

  const rows = await sql`
    UPDATE users
       SET password_hash = ${hash},
           role          = 'admin'
     WHERE email = ${email.toLowerCase().trim()}
 RETURNING id, email, display_name, role
  `;

  if (rows.length === 0) {
    console.error(`\n❌  No user found with email "${email}".\n`);
    process.exit(1);
  }

  const user = rows[0];
  console.log('\n✅  Done!\n');
  console.log(`    Name  : ${user.display_name}`);
  console.log(`    Email : ${user.email}`);
  console.log(`    Role  : ${user.role} (promoted to admin if it wasn't already)`);
  console.log('\n    You can now log in with the new password.\n');
} finally {
  await sql.end();
}
