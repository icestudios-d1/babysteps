import webpush from 'web-push';
import { db } from '@/db';
import { appSettings, pushSubscriptions } from '@/db/schema';
import { eq, inArray } from 'drizzle-orm';

export async function getSetting(key: string): Promise<string | null> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return row?.value ?? null;
}

/** Send a push notification to every subscribed device. Silently no-ops
 *  until setup has generated VAPID keys. Dead subscriptions are pruned. */
export async function sendPushToAll(title: string, body: string) {
  const [publicKey, privateKey] = await Promise.all([
    getSetting('vapid_public_key'),
    getSetting('vapid_private_key'),
  ]);
  if (!publicKey || !privateKey) return;

  webpush.setVapidDetails('mailto:sukaran.thakur@gmail.com', publicKey, privateKey);

  const subs = await db.select().from(pushSubscriptions);
  const dead: string[] = [];

  await Promise.all(
    subs.map(async sub => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title, body }),
        );
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(sub.endpoint);
      }
    }),
  );

  if (dead.length) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, dead));
  }
}
