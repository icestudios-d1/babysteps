export function formatAge(birthdate: string): string {
  const days = Math.floor((Date.now() - new Date(birthdate).getTime()) / 86400000);
  if (!Number.isFinite(days) || days < 0) return '';
  if (days < 84) return `${Math.floor(days / 7)}w ${days % 7}d old`;
  return `${Math.floor(days / 30.44)} months old`;
}

export function timeAgo(d: Date): string {
  const m = Math.floor((Date.now() - d.getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export const fmtClock = (d: Date) =>
  d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

export const fmtDay = (d: Date) =>
  d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** seconds → "12m 05s" */
export function fmtDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

/** Current local time formatted for <input type="datetime-local">. */
export function nowForDatetimeLocal(): string {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export const FEED_LABELS: Record<string, string> = {
  left_breast:  'L Breast',
  right_breast: 'R Breast',
  bottle:       'Bottle',
  spoon:        'Spoon',
};
