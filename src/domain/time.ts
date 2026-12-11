// Demo-clock helpers. All times are zone-less local strings, compared as if UTC so the result is the same
// on every machine. "YYYY-MM-DDTHH:mm" for moments, "YYYY-MM-DD" for due dates.
const ms = (t: string) => Date.parse(t.length === 10 ? `${t}T00:00:00Z` : `${t}:00Z`);

export const toMs = ms;
export const addMinutes = (t: string, m: number) => new Date(ms(t) + m * 60_000).toISOString().slice(0, 16);
export const addDays = (d: string, n: number) => new Date(ms(d) + n * 86_400_000).toISOString().slice(0, 10);
export const dateOf = (t: string) => t.slice(0, 10);
/** Whole days from date a to date b (b − a). */
export const daysBetween = (a: string, b: string) => Math.round((ms(dateOf(b)) - ms(dateOf(a))) / 86_400_000);
export const isBefore = (a: string, b: string) => ms(a) < ms(b);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (t: string) => ({ y: +t.slice(0, 4), m: +t.slice(5, 7), d: +t.slice(8, 10), hm: t.slice(11, 16) });

/** "2 Dec 2026, 10:42", or "2 Dec, 10:42" with year: false. */
export function formatTime(t: string, opts: { year?: boolean; time?: boolean } = {}) {
  const { y, m, d, hm } = parts(t);
  const date = `${d} ${MONTHS[m - 1]}${opts.year === false ? '' : ` ${y}`}`;
  return opts.time === false || !hm ? date : `${date}, ${hm}`;
}
export const formatDate = (t: string, year = true) => formatTime(t, { year, time: false });
