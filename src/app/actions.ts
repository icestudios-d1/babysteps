'use server';

import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import webpush from 'web-push';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { auth } from '@/auth';
import { db } from '@/db';
import {
  appSettings,
  diapers,
  feeds,
  pushSubscriptions,
  users,
  vitals,
} from '@/db/schema';
import { sendPushToAll } from '@/lib/push';

type Result = { ok: boolean; error?: string };

async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Not signed in');
  return session.user;
}

async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== 'admin') throw new Error('Admin only');
  return user;
}

function refresh() {
  revalidatePath('/');
  revalidatePath('/dashboard');
}

// ── Setup wizard ─────────────────────────────────────────────────────────────

export async function completeSetup(input: {
  name: string;
  email: string;
  password: string;
  babyName: string;
  babyBirthdate: string; // yyyy-mm-dd
}): Promise<Result> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users);
  if (count > 0) return { ok: false, error: 'Setup already completed.' };

  const email = input.email.toLowerCase().trim();
  if (!input.name.trim() || !email.includes('@'))
    return { ok: false, error: 'Name and a valid email are required.' };
  if (input.password.length < 8)
    return { ok: false, error: 'Password must be at least 8 characters.' };
  if (!input.babyName.trim())
    return { ok: false, error: "Please enter the baby's name." };

  await db.insert(users).values({
    email,
    displayName:  input.name.trim(),
    passwordHash: await bcrypt.hash(input.password, 12),
    role:         'admin',
  });

  // VAPID keys are generated once here — no manual env config for push.
  const vapid = webpush.generateVAPIDKeys();
  await db
    .insert(appSettings)
    .values([
      { key: 'baby_name',         value: input.babyName.trim() },
      { key: 'baby_birthdate',    value: input.babyBirthdate },
      { key: 'reminder_morning',  value: '08:00' },
      { key: 'reminder_evening',  value: '19:00' },
      { key: 'vapid_public_key',  value: vapid.publicKey },
      { key: 'vapid_private_key', value: vapid.privateKey },
    ])
    .onConflictDoNothing();

  return { ok: true };
}

// ── Vitals ───────────────────────────────────────────────────────────────────

export async function logVitals(input: {
  slot: string;
  weightKg?: string;
  respiration?: string;
  spo2?: string;
  heartRate?: string;
  note?: string;
}): Promise<Result> {
  const user = await requireUser();
  if (!['morning', 'evening', 'sos'].includes(input.slot))
    return { ok: false, error: 'Invalid slot.' };

  const num = (v?: string) => {
    if (!v?.trim()) return null;
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : NaN;
  };

  const weightKg = num(input.weightKg);
  const resp     = num(input.respiration);
  const spo2     = num(input.spo2);
  const hr       = num(input.heartRate);

  if ([weightKg, resp, spo2, hr].some(v => Number.isNaN(v)))
    return { ok: false, error: 'Readings must be numbers.' };
  if (weightKg === null && resp === null && spo2 === null && hr === null)
    return { ok: false, error: 'Enter at least one reading.' };

  // Sanity ranges — catches typos like SpO₂ 998 before they poison the charts.
  if (weightKg !== null && (weightKg < 0.5 || weightKg > 30))
    return { ok: false, error: 'Weight should be 0.5–30 kg.' };
  if (spo2 !== null && (spo2 < 50 || spo2 > 100))
    return { ok: false, error: 'SpO₂ should be 50–100%.' };
  if (hr !== null && (hr < 30 || hr > 300))
    return { ok: false, error: 'Heart rate should be 30–300 bpm.' };
  if (resp !== null && (resp < 5 || resp > 150))
    return { ok: false, error: 'Respiration should be 5–150 /min.' };

  await db.insert(vitals).values({
    slot:           input.slot,
    weightGrams:    weightKg === null ? null : Math.round(weightKg * 1000),
    respirationRpm: resp === null ? null : Math.round(resp),
    spo2:           spo2 === null ? null : Math.round(spo2),
    heartRateBpm:   hr === null ? null : Math.round(hr),
    note:           input.note?.trim() || null,
    recordedBy:     user.id,
  });

  refresh();
  return { ok: true };
}

export async function deleteVitals(id: string): Promise<Result> {
  await requireUser();
  await db.delete(vitals).where(eq(vitals.id, id));
  refresh();
  return { ok: true };
}

// ── Feeds ────────────────────────────────────────────────────────────────────

export async function startFeed(method: string): Promise<Result> {
  const user = await requireUser();
  if (!['left_breast', 'right_breast', 'bottle', 'spoon'].includes(method))
    return { ok: false, error: 'Invalid feed method.' };

  const [active] = await db
    .select({ id: feeds.id })
    .from(feeds)
    .where(isNull(feeds.endedAt))
    .limit(1);
  if (active) return { ok: false, error: 'A feed is already running.' };

  await db.insert(feeds).values({ method, recordedBy: user.id });
  refresh();
  return { ok: true };
}

export async function endFeed(id: string, amountMl?: number): Promise<Result> {
  await requireUser();
  await db
    .update(feeds)
    .set({
      endedAt:  new Date(),
      amountMl: amountMl && amountMl > 0 ? Math.round(amountMl) : null,
    })
    .where(and(eq(feeds.id, id), isNull(feeds.endedAt)));
  refresh();
  return { ok: true };
}

export async function logPastFeed(input: {
  method: string;
  startedAt: string; // datetime-local, e.g. "2026-07-03T14:30"
  durationMin: string;
  amountMl?: string;
}): Promise<Result> {
  const user = await requireUser();
  if (!['left_breast', 'right_breast', 'bottle', 'spoon'].includes(input.method))
    return { ok: false, error: 'Invalid feed method.' };

  const started = new Date(input.startedAt);
  if (Number.isNaN(started.getTime())) return { ok: false, error: 'Invalid start time.' };
  if (started.getTime() > Date.now() + 5 * 60_000)
    return { ok: false, error: 'Start time is in the future.' };

  const duration = parseFloat(input.durationMin);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 240)
    return { ok: false, error: 'Duration should be 1–240 minutes.' };

  const amount = input.amountMl?.trim() ? parseFloat(input.amountMl) : null;
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 500))
    return { ok: false, error: 'Amount should be 0–500 ml.' };

  await db.insert(feeds).values({
    method:     input.method,
    startedAt:  started,
    endedAt:    new Date(started.getTime() + duration * 60_000),
    amountMl:   amount,
    recordedBy: user.id,
  });
  refresh();
  return { ok: true };
}

export async function deleteFeed(id: string): Promise<Result> {
  await requireUser();
  await db.delete(feeds).where(eq(feeds.id, id));
  refresh();
  return { ok: true };
}

// ── Diapers ──────────────────────────────────────────────────────────────────

export async function logDiaper(kind: string): Promise<Result> {
  const user = await requireUser();
  if (!['pee', 'poo'].includes(kind)) return { ok: false, error: 'Invalid kind.' };
  await db.insert(diapers).values({ kind, recordedBy: user.id });
  refresh();
  return { ok: true };
}

export async function deleteDiaper(id: string): Promise<Result> {
  await requireUser();
  await db.delete(diapers).where(eq(diapers.id, id));
  refresh();
  return { ok: true };
}

// ── Family members (admin) ───────────────────────────────────────────────────

export async function addUser(input: {
  name: string;
  email: string;
  password: string;
  role: string;
}): Promise<Result> {
  await requireAdmin();
  const email = input.email.toLowerCase().trim();
  if (!input.name.trim() || !email.includes('@'))
    return { ok: false, error: 'Name and a valid email are required.' };
  if (input.password.length < 8)
    return { ok: false, error: 'Password must be at least 8 characters.' };

  const role = input.role === 'admin' ? 'admin' : 'member';
  try {
    await db.insert(users).values({
      email,
      displayName:  input.name.trim(),
      passwordHash: await bcrypt.hash(input.password, 12),
      role,
    });
  } catch {
    return { ok: false, error: 'That email is already registered.' };
  }
  revalidatePath('/settings');
  return { ok: true };
}

export async function removeUser(id: string): Promise<Result> {
  const admin = await requireAdmin();
  if (id === admin.id) return { ok: false, error: "You can't remove yourself." };
  await db.delete(users).where(eq(users.id, id));
  revalidatePath('/settings');
  return { ok: true };
}

// ── Settings & reminders ─────────────────────────────────────────────────────

export async function saveBabyProfile(input: {
  name: string;
  birthdate: string; // yyyy-mm-dd
}): Promise<Result> {
  await requireAdmin();
  if (!input.name.trim()) return { ok: false, error: 'Name is required.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.birthdate))
    return { ok: false, error: 'Birthdate must be a valid date.' };

  for (const [key, value] of [
    ['baby_name', input.name.trim()],
    ['baby_birthdate', input.birthdate],
  ] as const) {
    await db
      .insert(appSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: appSettings.key, set: { value } });
  }
  refresh();
  revalidatePath('/settings');
  return { ok: true };
}

export async function saveReminders(input: {
  morning: string;
  evening: string;
}): Promise<Result> {
  await requireAdmin();
  const valid = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if (!valid(input.morning) || !valid(input.evening))
    return { ok: false, error: 'Times must be HH:MM.' };

  for (const [key, value] of [
    ['reminder_morning', input.morning],
    ['reminder_evening', input.evening],
  ] as const) {
    await db
      .insert(appSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: appSettings.key, set: { value } });
  }
  revalidatePath('/settings');
  return { ok: true };
}

// ── Push notifications ───────────────────────────────────────────────────────

export async function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<Result> {
  const user = await requireUser();
  await db
    .insert(pushSubscriptions)
    .values({
      userId:   user.id,
      endpoint: sub.endpoint,
      p256dh:   sub.keys.p256dh,
      auth:     sub.keys.auth,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set:    { userId: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  await requireUser();
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  return { ok: true };
}

export async function sendTestPush(): Promise<Result> {
  await requireUser();
  await sendPushToAll('BabySteps', 'Test notification — reminders are working 🎉');
  return { ok: true };
}
