import { getSetting, sendPushToAll } from './push';

// ponytail: in-memory once-a-minute loop with in-memory dedupe — fine for a
// single container. Move to a real scheduler only if this ever runs replicated.
let started = false;
let lastSentKey = '';

export function startReminderLoop() {
  if (started) return;
  started = true;

  setInterval(async () => {
    try {
      const now = new Date();
      // Container TZ is set via the TZ env var (Asia/Kolkata), so local time is family time.
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const slots: Array<['morning' | 'evening', string]> = [
        ['morning', (await getSetting('reminder_morning')) ?? ''],
        ['evening', (await getSetting('reminder_evening')) ?? ''],
      ];

      for (const [slot, time] of slots) {
        const key = `${now.toDateString()}-${slot}`;
        if (time && time === hhmm && lastSentKey !== key) {
          lastSentKey = key;
          await sendPushToAll(
            'BabySteps — vitals time',
            `Time for the ${slot} reading: weight, SpO₂, heart rate & respiration.`,
          );
        }
      }
    } catch {
      // DB not ready / setup not done yet — try again next minute.
    }
  }, 60_000);

  console.log('[reminders] loop started (checks every 60s)');
}
