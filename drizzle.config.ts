import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    // Fallback lets `drizzle-kit generate` run during Docker build without a live DB
    url: process.env.DATABASE_URL || 'postgres://placeholder/placeholder',
  },
});
