import { desc, gte, isNotNull, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { appSettings, diapers, feeds, vitals } from '@/db/schema';
import { FEED_LABELS, fmtDuration } from '@/lib/format';
import { startReminderLoop } from '@/lib/reminders';
import HomeClient, { type ActivityItem } from './home-client';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  startReminderLoop(); // idempotent — covers `npm run dev` where no healthcheck runs
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [settingsRows, activeFeedRows, lastFeedRows, todayFeeds, todayDiapers, todayVitals] =
    await Promise.all([
      db.select().from(appSettings),
      db.select().from(feeds).where(isNull(feeds.endedAt)).limit(1),
      db.select().from(feeds).where(isNotNull(feeds.endedAt)).orderBy(desc(feeds.startedAt)).limit(1),
      db.select().from(feeds).where(gte(feeds.startedAt, startOfDay)).orderBy(desc(feeds.startedAt)),
      db.select().from(diapers).where(gte(diapers.at, startOfDay)).orderBy(desc(diapers.at)),
      db.select().from(vitals).where(gte(vitals.takenAt, startOfDay)).orderBy(desc(vitals.takenAt)),
    ]);

  const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));
  const activeFeed = activeFeedRows[0] ?? null;
  const lastFeed = lastFeedRows[0] ?? null;

  // Today's activity feed (for review + mistap undo)
  const activity: ActivityItem[] = [
    ...todayFeeds
      .filter(f => f.endedAt)
      .map(f => ({
        type: 'feed' as const,
        id:   f.id,
        at:   f.startedAt.toISOString(),
        label: `🍼 ${FEED_LABELS[f.method] ?? f.method} · ${fmtDuration(
          (f.endedAt!.getTime() - f.startedAt.getTime()) / 1000,
        )}${f.amountMl ? ` · ${f.amountMl} ml` : ''}`,
      })),
    ...todayDiapers.map(d => ({
      type: 'diaper' as const,
      id:   d.id,
      at:   d.at.toISOString(),
      label: d.kind === 'pee' ? '💧 Pee' : '💩 Poo',
    })),
    ...todayVitals.map(v => ({
      type: 'vitals' as const,
      id:   v.id,
      at:   v.takenAt.toISOString(),
      label: `❤️ ${v.slot.toUpperCase()} — ${[
        v.weightGrams != null ? `${(v.weightGrams / 1000).toFixed(2)} kg` : null,
        v.spo2 != null ? `SpO₂ ${v.spo2}%` : null,
        v.heartRateBpm != null ? `${v.heartRateBpm} bpm` : null,
        v.respirationRpm != null ? `${v.respirationRpm} /min` : null,
      ]
        .filter(Boolean)
        .join(', ')}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <HomeClient
      babyName={settings.baby_name ?? 'Baby'}
      babyBirthdate={settings.baby_birthdate ?? ''}
      vapidPublicKey={settings.vapid_public_key ?? ''}
      activeFeed={
        activeFeed
          ? { id: activeFeed.id, method: activeFeed.method, startedAt: activeFeed.startedAt.toISOString() }
          : null
      }
      lastFeedStartedAt={lastFeed?.startedAt.toISOString() ?? null}
      todayCounts={{
        feeds:      todayFeeds.filter(f => f.endedAt).length,
        pee:        todayDiapers.filter(d => d.kind === 'pee').length,
        poo:        todayDiapers.filter(d => d.kind === 'poo').length,
        slotsDone:  [...new Set(todayVitals.map(v => v.slot))],
      }}
      activity={activity}
    />
  );
}
