import { NextResponse } from 'next/server';
import { db } from '@/db';
import { appSettings } from '@/db/schema';
import { startReminderLoop } from '@/lib/reminders';

export async function GET() {
  // ponytail: reminder loop bootstraps here instead of instrumentation.ts —
  // web-push can't compile for the edge pass. The Docker healthcheck hits this
  // route every 60s, so the loop is always running within a minute of boot.
  startReminderLoop();
  try {
    // Lightweight DB ping
    await db.select().from(appSettings).limit(1);
    return NextResponse.json({ status: 'ok' });
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}
