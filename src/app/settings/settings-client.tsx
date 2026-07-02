'use client';

import * as React from 'react';
import { addUser, removeUser, saveBabyProfile, saveReminders, sendTestPush } from '@/app/actions';

type Member = { id: string; name: string; email: string; role: string };

type Props = {
  isAdmin: boolean;
  currentUserId: string;
  members: Member[];
  reminderMorning: string;
  reminderEvening: string;
  babyName: string;
  babyBirthdate: string;
};

export default function SettingsClient(props: Props) {
  const [msg, setMsg] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(''), 3000);
  };
  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg: string) => {
    setBusy(true);
    try {
      const r = await fn();
      flash(r.ok ? okMsg : (r.error ?? 'Something went wrong'));
      return r.ok;
    } catch {
      flash('Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const [baby, setBaby] = React.useState({ name: props.babyName, birthdate: props.babyBirthdate });
  const [newUser, setNewUser] = React.useState({ name: '', email: '', password: '', role: 'member' });
  const [times, setTimes] = React.useState({
    morning: props.reminderMorning,
    evening: props.reminderEvening,
  });

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-xl bg-stone-800 px-4 py-2 text-center text-sm text-white">{msg}</div>
      )}

      {/* ── Baby profile ── */}
      <section className="card space-y-3">
        <h2 className="font-semibold">👶 Baby</h2>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Name</label>
            <input className="input" value={baby.name} disabled={!props.isAdmin}
              onChange={e => setBaby(b => ({ ...b, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">Date of birth</label>
            <input className="input" type="date" value={baby.birthdate} disabled={!props.isAdmin}
              onChange={e => setBaby(b => ({ ...b, birthdate: e.target.value }))} />
          </div>
        </div>
        {props.isAdmin && (
          <button
            className="btn w-full bg-orange-500 py-2.5 text-white hover:bg-orange-600"
            disabled={busy}
            onClick={() => run(() => saveBabyProfile(baby), 'Baby profile saved ✓')}
          >
            Save Baby Profile
          </button>
        )}
      </section>

      {/* ── Family members ── */}
      <section className="card space-y-3">
        <h2 className="font-semibold">👨‍👩‍👧 Family &amp; care team</h2>
        <ul className="divide-y divide-orange-50">
          {props.members.map(m => (
            <li key={m.id} className="flex items-center gap-2 py-2 text-sm">
              <div className="flex-1">
                <p className="font-medium">
                  {m.name}
                  {m.role === 'admin' && (
                    <span className="ml-2 rounded bg-orange-100 px-1.5 py-0.5 text-xs text-orange-700">admin</span>
                  )}
                </p>
                <p className="text-xs text-stone-400">{m.email}</p>
              </div>
              {props.isAdmin && m.id !== props.currentUserId && (
                <button
                  className="px-2 text-stone-300 hover:text-red-500"
                  disabled={busy}
                  title="Remove member"
                  onClick={() => {
                    if (!confirm(`Remove ${m.name}?`)) return;
                    run(() => removeUser(m.id), 'Member removed');
                  }}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>

        {props.isAdmin && (
          <form
            className="space-y-2 border-t border-orange-50 pt-3"
            onSubmit={async e => {
              e.preventDefault();
              const ok = await run(() => addUser(newUser), 'Member added ✓');
              if (ok) setNewUser({ name: '', email: '', password: '', role: 'member' });
            }}
          >
            <p className="text-sm font-medium text-stone-600">Add member</p>
            <input className="input" placeholder="Name" required value={newUser.name}
              onChange={e => setNewUser(u => ({ ...u, name: e.target.value }))} />
            <input className="input" type="email" placeholder="Email" required value={newUser.email}
              onChange={e => setNewUser(u => ({ ...u, email: e.target.value }))} />
            <input className="input" type="password" placeholder="Password (min 8 chars)" required minLength={8}
              value={newUser.password}
              onChange={e => setNewUser(u => ({ ...u, password: e.target.value }))} />
            <select className="input" value={newUser.role}
              onChange={e => setNewUser(u => ({ ...u, role: e.target.value }))}>
              <option value="member">Member (family / pediatrician)</option>
              <option value="admin">Admin</option>
            </select>
            <button className="btn w-full bg-orange-500 py-2.5 text-white hover:bg-orange-600" disabled={busy}>
              Add Member
            </button>
          </form>
        )}
      </section>

      {/* ── Reminders ── */}
      <section className="card space-y-3">
        <h2 className="font-semibold">🔔 Vitals reminders</h2>
        <p className="text-sm text-stone-500">
          Every device that enabled notifications (button on the home screen) gets a push at these times.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Morning</label>
            <input className="input" type="time" value={times.morning} disabled={!props.isAdmin}
              onChange={e => setTimes(t => ({ ...t, morning: e.target.value }))} />
          </div>
          <div>
            <label className="label">Evening</label>
            <input className="input" type="time" value={times.evening} disabled={!props.isAdmin}
              onChange={e => setTimes(t => ({ ...t, evening: e.target.value }))} />
          </div>
        </div>
        <div className="flex gap-2">
          {props.isAdmin && (
            <button
              className="btn flex-1 bg-orange-500 py-2.5 text-white hover:bg-orange-600"
              disabled={busy}
              onClick={() => run(() => saveReminders(times), 'Reminder times saved ✓')}
            >
              Save Times
            </button>
          )}
          <button
            className="btn flex-1 bg-stone-100 py-2.5 text-stone-700 hover:bg-stone-200"
            disabled={busy}
            onClick={() => run(() => sendTestPush(), 'Test sent to all subscribed devices')}
          >
            Send Test Notification
          </button>
        </div>
      </section>
    </div>
  );
}
