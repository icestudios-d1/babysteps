'use client';

import * as React from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import {
  deleteDiaper,
  deleteFeed,
  deleteVitals,
  endFeed,
  logDiaper,
  logPastFeed,
  logVitals,
  savePushSubscription,
  startFeed,
} from './actions';
import { FEED_LABELS, fmtClock, formatAge, nowForDatetimeLocal, timeAgo } from '@/lib/format';

export type ActivityItem = {
  type: 'feed' | 'diaper' | 'vitals';
  id: string;
  at: string; // ISO
  label: string;
};

type Props = {
  babyName: string;
  babyBirthdate: string;
  vapidPublicKey: string;
  activeFeed: { id: string; method: string; startedAt: string } | null;
  lastFeedStartedAt: string | null;
  todayCounts: { feeds: number; pee: number; poo: number; slotsDone: string[] };
  activity: ActivityItem[];
};

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

function defaultSlot(): 'morning' | 'evening' | 'sos' {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h >= 17) return 'evening';
  return 'sos';
}

export default function HomeClient(props: Props) {
  const [msg, setMsg] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(''), 3000);
  };

  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg: string) => {
    setBusy(true);
    try {
      const r = await fn();
      flash(r.ok ? okMsg : (r.error ?? 'Something went wrong'));
    } catch {
      flash('Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  // ── Feed timer ─────────────────────────────────────────────────────────────
  const [elapsed, setElapsed] = React.useState<number | null>(null);
  const [amountMl, setAmountMl] = React.useState('');

  // ── Log a past feed (missed starting the timer) ─────────────────────────────
  const [showPastFeed, setShowPastFeed] = React.useState(false);
  const [pastFeed, setPastFeed] = React.useState({
    method:      'left_breast',
    startedAt:   nowForDatetimeLocal(),
    durationMin: '15',
    amountMl:    '',
  });

  const savePastFeed = () =>
    run(async () => {
      const r = await logPastFeed(pastFeed);
      if (r.ok) {
        setShowPastFeed(false);
        setPastFeed({ method: 'left_breast', startedAt: nowForDatetimeLocal(), durationMin: '15', amountMl: '' });
      }
      return r;
    }, 'Past feed logged ✓');
  React.useEffect(() => {
    if (!props.activeFeed) { setElapsed(null); return; }
    const started = new Date(props.activeFeed.startedAt).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [props.activeFeed]);

  // ── Vitals form ────────────────────────────────────────────────────────────
  const [slot, setSlot] = React.useState<'morning' | 'evening' | 'sos'>(defaultSlot());
  const [vit, setVit] = React.useState({ weightKg: '', spo2: '', heartRate: '', respiration: '', note: '' });
  const setV = (k: keyof typeof vit) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setVit(f => ({ ...f, [k]: e.target.value }));

  const saveVitals = () =>
    run(async () => {
      const r = await logVitals({ slot, ...vit });
      if (r.ok) setVit({ weightKg: '', spo2: '', heartRate: '', respiration: '', note: '' });
      return r;
    }, 'Vitals saved ✓');

  // ── Push notifications ─────────────────────────────────────────────────────
  const [pushState, setPushState] = React.useState<'unknown' | 'unsupported' | 'off' | 'on'>('unknown');
  const [iosNotInstalled, setIosNotInstalled] = React.useState(false);
  React.useEffect(() => {
    const ua = navigator.userAgent;
    const isIOS = /iP(hone|ad|od)/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;
    setIosNotInstalled(isIOS && !isStandalone);

    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !props.vapidPublicKey) {
        setPushState('unsupported');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setPushState(sub ? 'on' : 'off');
    })().catch(() => setPushState('unsupported'));
  }, [props.vapidPublicKey]);

  const enablePush = async () => {
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { flash('Notifications blocked in browser settings'); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(props.vapidPublicKey),
      });
      await savePushSubscription(sub.toJSON() as any);
      setPushState('on');
      flash('Reminders enabled on this device ✓');
    } catch {
      flash('Could not enable notifications');
    }
  };

  const { activeFeed, todayCounts } = props;

  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pb-10 lg:max-w-2xl">
      {/* ── Header ── */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">👶 {props.babyName}</h1>
          {props.babyBirthdate && (
            <p className="text-sm text-stone-500">{formatAge(props.babyBirthdate)}</p>
          )}
        </div>
        <nav className="flex items-center gap-3 text-sm">
          <Link href="/dashboard" className="font-medium text-orange-600">Dashboard</Link>
          <Link href="/settings" className="font-medium text-orange-600">Settings</Link>
          <button onClick={() => signOut({ callbackUrl: '/login' })} className="text-stone-400" title="Sign out">
            ⎋
          </button>
        </nav>
      </header>

      {msg && (
        <div className="rounded-xl bg-stone-800 px-4 py-2 text-center text-sm text-white">{msg}</div>
      )}

      {/* ── Feeding ── */}
      <section className="card space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">🍼 Feeding</h2>
          <span className="text-xs text-stone-500">
            {todayCounts.feeds} today
            {props.lastFeedStartedAt && !activeFeed &&
              ` · last ${timeAgo(new Date(props.lastFeedStartedAt))}`}
          </span>
        </div>

        {activeFeed ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-stone-500">
              {FEED_LABELS[activeFeed.method]} · started {fmtClock(new Date(activeFeed.startedAt))}
            </p>
            <p className="font-mono text-5xl font-bold tabular-nums text-orange-600">
              {elapsed === null
                ? '…'
                : `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`}
            </p>
            {(activeFeed.method === 'bottle' || activeFeed.method === 'spoon') && (
              <input
                className="input text-center"
                type="number"
                inputMode="numeric"
                placeholder="Amount (ml) — optional"
                value={amountMl}
                onChange={e => setAmountMl(e.target.value)}
              />
            )}
            <div className="flex gap-2">
              <button
                className="btn flex-1 bg-green-600 py-4 text-lg text-white hover:bg-green-700"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await endFeed(activeFeed.id, parseFloat(amountMl) || undefined);
                    if (r.ok) setAmountMl('');
                    return r;
                  }, 'Feed saved ✓')
                }
              >
                ✓ Feed Done
              </button>
              <button
                className="btn bg-stone-200 px-4 text-stone-600 hover:bg-stone-300"
                disabled={busy}
                onClick={() => run(() => deleteFeed(activeFeed.id), 'Feed discarded')}
                title="Discard — started by mistake"
              >
                ✕
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              {(['left_breast', 'right_breast', 'bottle', 'spoon'] as const).map(m => (
                <button
                  key={m}
                  className="btn bg-orange-100 py-5 text-lg text-orange-800 hover:bg-orange-200"
                  disabled={busy}
                  onClick={() => run(() => startFeed(m), `${FEED_LABELS[m]} timer started`)}
                >
                  {FEED_LABELS[m]}
                </button>
              ))}
            </div>

            <button
              className="text-sm font-medium text-orange-600"
              onClick={() => setShowPastFeed(s => !s)}
            >
              {showPastFeed ? 'Cancel' : '+ Log a feed that already happened'}
            </button>

            {showPastFeed && (
              <div className="space-y-2 border-t border-orange-50 pt-3">
                <select
                  className="input"
                  value={pastFeed.method}
                  onChange={e => setPastFeed(f => ({ ...f, method: e.target.value }))}
                >
                  {(['left_breast', 'right_breast', 'bottle', 'spoon'] as const).map(m => (
                    <option key={m} value={m}>{FEED_LABELS[m]}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label">Started</label>
                    <input
                      className="input"
                      type="datetime-local"
                      value={pastFeed.startedAt}
                      onChange={e => setPastFeed(f => ({ ...f, startedAt: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="label">Duration (min)</label>
                    <input
                      className="input"
                      type="number"
                      inputMode="numeric"
                      value={pastFeed.durationMin}
                      onChange={e => setPastFeed(f => ({ ...f, durationMin: e.target.value }))}
                    />
                  </div>
                </div>
                {(pastFeed.method === 'bottle' || pastFeed.method === 'spoon') && (
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    placeholder="Amount (ml) — optional"
                    value={pastFeed.amountMl}
                    onChange={e => setPastFeed(f => ({ ...f, amountMl: e.target.value }))}
                  />
                )}
                <button
                  className="btn w-full bg-orange-500 py-2.5 text-white hover:bg-orange-600"
                  disabled={busy}
                  onClick={savePastFeed}
                >
                  Save Feed
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* ── Diapers ── */}
      <section className="card space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">🧷 Diaper</h2>
          <span className="text-xs text-stone-500">
            💧 {todayCounts.pee} · 💩 {todayCounts.poo} today
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn bg-sky-100 py-5 text-lg text-sky-800 hover:bg-sky-200"
            disabled={busy}
            onClick={() => run(() => logDiaper('pee'), 'Pee logged ✓')}
          >
            💧 Pee
          </button>
          <button
            className="btn bg-amber-100 py-5 text-lg text-amber-900 hover:bg-amber-200"
            disabled={busy}
            onClick={() => run(() => logDiaper('poo'), 'Poo logged ✓')}
          >
            💩 Poo
          </button>
        </div>
      </section>

      {/* ── Vitals ── */}
      <section className="card space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">❤️ Vitals</h2>
          <span className="text-xs text-stone-500">
            {todayCounts.slotsDone.length
              ? `done: ${todayCounts.slotsDone.join(', ')}`
              : 'none recorded today'}
          </span>
        </div>

        <div className="flex gap-2">
          {(['morning', 'evening', 'sos'] as const).map(s => (
            <button
              key={s}
              onClick={() => setSlot(s)}
              className={`btn flex-1 py-2 text-sm capitalize ${
                slot === s ? 'bg-orange-500 text-white' : 'bg-stone-100 text-stone-600'
              }`}
            >
              {s === 'sos' ? 'SOS' : s}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Weight (kg)</label>
            <input className="input" type="number" step="0.01" inputMode="decimal"
              placeholder="4.25" value={vit.weightKg} onChange={setV('weightKg')} />
          </div>
          <div>
            <label className="label">SpO₂ (%)</label>
            <input className="input" type="number" inputMode="numeric"
              placeholder="98" value={vit.spo2} onChange={setV('spo2')} />
          </div>
          <div>
            <label className="label">Heart rate (bpm)</label>
            <input className="input" type="number" inputMode="numeric"
              placeholder="130" value={vit.heartRate} onChange={setV('heartRate')} />
          </div>
          <div>
            <label className="label">Respiration (/min)</label>
            <input className="input" type="number" inputMode="numeric"
              placeholder="40" value={vit.respiration} onChange={setV('respiration')} />
          </div>
        </div>
        <input className="input" placeholder="Note (optional)" value={vit.note} onChange={setV('note')} />
        <button
          className="btn w-full bg-orange-500 py-3 text-white hover:bg-orange-600"
          disabled={busy}
          onClick={saveVitals}
        >
          Save Vitals
        </button>
      </section>

      {/* ── Reminders ── */}
      {pushState === 'off' && (
        <button className="card w-full text-left text-sm text-stone-600" onClick={enablePush}>
          🔔 <span className="font-medium text-orange-600">Enable reminders on this device</span>
          {' '}— get a nudge at vitals time (morning &amp; evening).
        </button>
      )}
      {pushState === 'unsupported' && iosNotInstalled && (
        <div className="card text-sm text-stone-600">
          📱 <span className="font-medium text-orange-600">On iPhone:</span> tap the Share icon in
          Safari → <span className="font-medium">Add to Home Screen</span>. Reminders (and this
          notice) only work once BabySteps is opened from that home screen icon — it's an iOS
          restriction, not a bug.
        </div>
      )}

      {/* ── Today's activity ── */}
      <section className="card space-y-2">
        <h2 className="font-semibold">📋 Today</h2>
        {props.activity.length === 0 && (
          <p className="text-sm text-stone-400">Nothing logged yet today.</p>
        )}
        <ul className="divide-y divide-orange-50">
          {props.activity.map(item => (
            <li key={`${item.type}-${item.id}`} className="flex items-center gap-2 py-2 text-sm">
              <span className="w-14 shrink-0 tabular-nums text-stone-400">
                {fmtClock(new Date(item.at))}
              </span>
              <span className="flex-1">{item.label}</span>
              <button
                className="px-2 text-stone-300 hover:text-red-500"
                title="Delete entry"
                disabled={busy}
                onClick={() => {
                  if (!confirm('Delete this entry?')) return;
                  const del =
                    item.type === 'feed' ? deleteFeed :
                    item.type === 'diaper' ? deleteDiaper : deleteVitals;
                  run(() => del(item.id), 'Entry deleted');
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
