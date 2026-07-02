import Link from 'next/link';
import { asc } from 'drizzle-orm';
import { auth } from '@/auth';
import { db } from '@/db';
import { appSettings, users } from '@/db/schema';
import SettingsClient from './settings-client';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await auth();
  const [settingsRows, allUsers] = await Promise.all([
    db.select().from(appSettings),
    db
      .select({
        id:    users.id,
        name:  users.displayName,
        email: users.email,
        role:  users.role,
      })
      .from(users)
      .orderBy(asc(users.createdAt)),
  ]);
  const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));

  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pb-10">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">⚙️ Settings</h1>
        <Link href="/" className="btn bg-orange-500 px-4 py-2 text-sm text-white">← Log</Link>
      </header>

      <SettingsClient
        isAdmin={session?.user?.role === 'admin'}
        currentUserId={session?.user?.id ?? ''}
        members={allUsers}
        reminderMorning={settings.reminder_morning ?? '08:00'}
        reminderEvening={settings.reminder_evening ?? '19:00'}
        babyName={settings.baby_name ?? ''}
        babyBirthdate={settings.baby_birthdate ?? ''}
      />
    </main>
  );
}
