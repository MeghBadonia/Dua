export const dayKey = (d: Date | number = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const fromKey = (key: string, time = '') => { const [y = 1970, m = 1, d = 1] = key.split('-').map(Number), [h = 0, min = 0] = time.split(':').map(Number); return new Date(y, m - 1, d, h, min); };
export const addDays = (key: string, n: number) => { const d = fromKey(key); d.setDate(d.getDate() + n); return dayKey(d); };
export const dayLabel = (key: string) => (key === dayKey() ? 'Today' : key === addDays(dayKey(), 1) ? 'Tomorrow' : key === addDays(dayKey(), -1) ? 'Yesterday' : fromKey(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }));
/** Days in a row up to today. Today still being open doesn't break the run. */
export function streak(days: string[], today = dayKey()) {
  const set = new Set(days);
  let at = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(at)) { n++; at = addDays(at, -1); }
  return n;
}
