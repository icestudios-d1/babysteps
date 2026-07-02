FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Generate Drizzle migration files from schema (no DB connection needed)
RUN npx drizzle-kit generate

# Build Next.js standalone output
RUN npm run build

# ── Runner ──────────────────────────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

COPY --from=builder /app/public                                     ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone     ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static         ./.next/static

# Migration SQL files (referenced by migrate.mjs at runtime)
COPY --from=builder --chown=nextjs:nodejs /app/drizzle              ./drizzle

# Standalone migration runner
COPY --from=builder --chown=nextjs:nodejs /app/migrate.mjs          ./migrate.mjs

# Copy the packages that migrate.mjs / reset-admin.mjs need explicitly — the
# Next.js standalone tracer may store them in a sub-path not visible to plain node.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/drizzle-orm    ./node_modules/drizzle-orm
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/postgres       ./node_modules/postgres
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/bcryptjs       ./node_modules/bcryptjs

# Emergency recovery scripts (e.g. reset-admin.mjs)
COPY --from=builder --chown=nextjs:nodejs /app/scripts                ./scripts

USER nextjs
EXPOSE 3000

# Run migrations first, then start the Next.js server.
CMD ["sh", "-c", "node /app/migrate.mjs && node /app/server.js"]
