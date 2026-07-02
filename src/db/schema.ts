import { pgTable, text, uuid, integer, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id:           uuid('id').primaryKey().defaultRandom(),
  email:        text('email').notNull().unique(),
  displayName:  text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role:         text('role').notNull().default('member'), // 'admin' | 'member'
  createdAt:    timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  key:   text('key').primaryKey(),
  value: text('value').notNull(),
});

// One row per reading session; all four metrics optional so a quick
// SpO2-only check doesn't force fake zeros into the other columns.
export const vitals = pgTable('vitals', {
  id:             uuid('id').primaryKey().defaultRandom(),
  slot:           text('slot').notNull(), // 'morning' | 'evening' | 'sos'
  weightGrams:    integer('weight_grams'),
  respirationRpm: integer('respiration_rpm'),
  spo2:           integer('spo2'),
  heartRateBpm:   integer('heart_rate_bpm'),
  note:           text('note'),
  recordedBy:     uuid('recorded_by').references(() => users.id),
  takenAt:        timestamp('taken_at', { withTimezone: true }).notNull().defaultNow(),
});

// endedAt NULL = feed currently in progress (the running timer lives in the
// DB, so it survives reloads and shows on every family member's device).
export const feeds = pgTable('feeds', {
  id:         uuid('id').primaryKey().defaultRandom(),
  method:     text('method').notNull(), // 'left_breast' | 'right_breast' | 'bottle' | 'spoon'
  startedAt:  timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  endedAt:    timestamp('ended_at', { withTimezone: true }),
  amountMl:   integer('amount_ml'),
  recordedBy: uuid('recorded_by').references(() => users.id),
});

export const diapers = pgTable('diapers', {
  id:         uuid('id').primaryKey().defaultRandom(),
  kind:       text('kind').notNull(), // 'pee' | 'poo'
  at:         timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  recordedBy: uuid('recorded_by').references(() => users.id),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  id:        uuid('id').primaryKey().defaultRandom(),
  userId:    uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  endpoint:  text('endpoint').notNull().unique(),
  p256dh:    text('p256dh').notNull(),
  auth:      text('auth').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
