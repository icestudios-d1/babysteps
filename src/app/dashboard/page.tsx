import Link from 'next/link';
import { asc, gte, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { appSettings, diapers, feeds, users, vitals } from '@/db/schema';
import { FEED_LABELS, fmtClock, fmtDay, fmtDuration, formatAge } from '@/lib/format';
import Charts from './charts';

export const dynamic = 'force-dynamic';

const DAYS = 30;

function gapText(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.round((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default async function DashboardPage() {
  const since = new Date(Date.now() - DAYS * 86400000);

  const [settingsRows, allVitals, allFeeds, allDiapers, allUsers] = await Promise.all([
    db.select().from(appSettings),
    db.select().from(vitals).where(gte(vitals.takenAt, since)).orderBy(asc(vitals.takenAt)),
    db.select().from(feeds)
      .where(isNotNull(feeds.endedAt))
      .orderBy(asc(feeds.startedAt)),
    db.select().from(diapers).where(gte(diapers.at, since)).orderBy(asc(diapers.at)),
    db.select({ id: users.id, name: users.displayName }).from(users),
  ]);

  const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));
  const userName = Object.fromEntries(allUsers.map(u => [u.id, u.name]));

  // ── Vitals series (per reading) ────────────────────────────────────────────
  const slotTag = (s: string) => (s === 'morning' ? 'am' : s === 'evening' ? 'pm' : 'sos');
  const vitalsSeries = allVitals.map(v => ({
    label: `${fmtDay(v.takenAt)} ${slotTag(v.slot)}`,
    kg:    v.weightGrams != null ? +(v.weightGrams / 1000).toFixed(2) : null,
    spo2:  v.spo2,
    hr:    v.heartRateBpm,
    resp:  v.respirationRpm,
  }));

  // ── Feeds: per-day counts/minutes + gaps between feed starts ──────────────
  const feedsByDay = new Map<string, { day: string; count: number; minutes: number }>();
  for (const f of allFeeds) {
    if (f.startedAt < since) continue;
    const day = fmtDay(f.startedAt);
    const row = feedsByDay.get(day) ?? { day, count: 0, minutes: 0 };
    row.count += 1;
    row.minutes += Math.round((f.endedAt!.getTime() - f.startedAt.getTime()) / 60000);
    feedsByDay.set(day, row);
  }

  const gaps: number[] = [];
  for (let i = 1; i < allFeeds.length; i++) {
    gaps.push(allFeeds[i].startedAt.getTime() - allFeeds[i - 1].startedAt.getTime());
  }
  const last24h = Date.now() - 86400000;
  const gaps24h = gaps.filter((_, i) => allFeeds[i + 1].startedAt.getTime() >= last24h);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

  // ── Diapers per day ────────────────────────────────────────────────────────
  const diapersByDay = new Map<string, { day: string; pee: number; poo: number }>();
  for (const d of allDiapers) {
    const day = fmtDay(d.at);
    const row = diapersByDay.get(day) ?? { day, pee: 0, poo: 0 };
    row[d.kind as 'pee' | 'poo'] += 1;
    diapersByDay.set(day, row);
  }

  // ── Stat cards ─────────────────────────────────────────────────────────────
  const weights = allVitals.filter(v => v.weightGrams != null);
  const lastWeight = weights.at(-1);
  const prevWeight = weights.at(-2);
  const weightDelta =
    lastWeight && prevWeight ? lastWeight.weightGrams! - prevWeight.weightGrams! : null;

  const lastVital = allVitals.at(-1);
  const feeds24h = allFeeds.filter(f => f.startedAt.getTime() >= last24h).length;
  const diapers24h = allDiapers.filter(d => d.at.getTime() >= last24h);

  const stats = [
    {
      title: 'Weight',
      value: lastWeight ? `${(lastWeight.weightGrams! / 1000).toFixed(2)} kg` : '—',
      sub:
        weightDelta != null
          ? `${weightDelta >= 0 ? '+' : ''}${weightDelta} g since previous`
          : 'latest reading',
    },
    {
      title: 'Feeds (24h)',
      value: String(feeds24h),
      sub: gaps24h.length ? `avg gap ${gapText(avg(gaps24h))}` : 'no gap data yet',
    },
    {
      title: 'Diapers (24h)',
      value: `💧 ${diapers24h.filter(d => d.kind === 'pee').length} · 💩 ${diapers24h.filter(d => d.kind === 'poo').length}`,
      sub: 'pee · poo',
    },
    {
      title: 'Latest vitals',
      value: lastVital
        ? [
            lastVital.spo2 != null ? `SpO₂ ${lastVital.spo2}%` : null,
            lastVital.heartRateBpm != null ? `${lastVital.heartRateBpm} bpm` : null,
          ]
            .filter(Boolean)
            .join(' · ') || '—'
        : '—',
      sub: lastVital ? `${lastVital.slot} · ${fmtDay(lastVital.takenAt)}` : 'no readings yet',
    },
  ];

  // ── Recent tables ──────────────────────────────────────────────────────────
  const recentVitals = [...allVitals].reverse().slice(0, 15);
  const recentFeeds = [...allFeeds].reverse().slice(0, 15).map((f, idx, arr) => {
    const prev = arr[idx + 1] ?? null;
    return {
      ...f,
      gapMs: prev ? f.startedAt.getTime() - prev.startedAt.getTime() : null,
    };
  });

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4 pb-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">📊 {settings.baby_name ?? 'Baby'} — Dashboard</h1>
          {settings.baby_birthdate && (
            <p className="text-sm text-stone-500">
              {formatAge(settings.baby_birthdate)} · last {DAYS} days
            </p>
          )}
        </div>
        <Link href="/" className="btn bg-orange-500 px-4 py-2 text-sm text-white">← Log</Link>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(s => (
          <div key={s.title} className="card">
            <p className="text-xs uppercase tracking-wide text-stone-400">{s.title}</p>
            <p className="mt-1 text-xl font-bold">{s.value}</p>
            <p className="text-xs text-stone-500">{s.sub}</p>
          </div>
        ))}
      </div>

      <Charts
        vitalsSeries={vitalsSeries}
        feedsPerDay={[...feedsByDay.values()]}
        diapersPerDay={[...diapersByDay.values()]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Vitals log */}
        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-semibold">Recent vitals</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-stone-400">
                <th className="py-1 pr-2">When</th>
                <th className="py-1 pr-2">Slot</th>
                <th className="py-1 pr-2">Kg</th>
                <th className="py-1 pr-2">SpO₂</th>
                <th className="py-1 pr-2">HR</th>
                <th className="py-1 pr-2">Resp</th>
                <th className="py-1">By</th>
              </tr>
            </thead>
            <tbody>
              {recentVitals.map(v => (
                <tr key={v.id} className="border-t border-orange-50">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {fmtDay(v.takenAt)} {fmtClock(v.takenAt)}
                  </td>
                  <td className="py-1.5 pr-2 capitalize">{v.slot}</td>
                  <td className="py-1.5 pr-2">{v.weightGrams != null ? (v.weightGrams / 1000).toFixed(2) : '·'}</td>
                  <td className="py-1.5 pr-2">{v.spo2 ?? '·'}</td>
                  <td className="py-1.5 pr-2">{v.heartRateBpm ?? '·'}</td>
                  <td className="py-1.5 pr-2">{v.respirationRpm ?? '·'}</td>
                  <td className="py-1.5 text-stone-500">{v.recordedBy ? userName[v.recordedBy] ?? '' : ''}</td>
                </tr>
              ))}
              {recentVitals.length === 0 && (
                <tr><td colSpan={7} className="py-3 text-stone-400">No vitals recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Feed log with gaps */}
        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-semibold">Recent feeds</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-stone-400">
                <th className="py-1 pr-2">Started</th>
                <th className="py-1 pr-2">Type</th>
                <th className="py-1 pr-2">Duration</th>
                <th className="py-1 pr-2">Amount</th>
                <th className="py-1">Gap from prev.</th>
              </tr>
            </thead>
            <tbody>
              {recentFeeds.map(f => (
                <tr key={f.id} className="border-t border-orange-50">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {fmtDay(f.startedAt)} {fmtClock(f.startedAt)}
                  </td>
                  <td className="py-1.5 pr-2">{FEED_LABELS[f.method] ?? f.method}</td>
                  <td className="py-1.5 pr-2">
                    {fmtDuration((f.endedAt!.getTime() - f.startedAt.getTime()) / 1000)}
                  </td>
                  <td className="py-1.5 pr-2">{f.amountMl ? `${f.amountMl} ml` : '·'}</td>
                  <td className="py-1.5">{f.gapMs != null ? gapText(f.gapMs) : '·'}</td>
                </tr>
              ))}
              {recentFeeds.length === 0 && (
                <tr><td colSpan={5} className="py-3 text-stone-400">No feeds recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
