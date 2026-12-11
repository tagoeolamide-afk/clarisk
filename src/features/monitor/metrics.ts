// T01 Dashboard and T02 Register: one filter scope, shared by both screens through the URL, and the figures
// calculated from the records the viewer may see (never stored, IA §3). "Open these 5 in the register" carries the
// same parameters, so both screens always agree.
import { canViewAction, visibleIncidents } from '../../domain/access';
import { daysOverdue, isOpenAction, isOverdue, summaryGroup } from '../../domain/derive';
import { departments, person, type Person } from '../../domain/people';
import { addDays } from '../../domain/time';
import type { Action, Category, Db, Department, Incident, Severity } from '../../domain/types';

export type Scope = { period: string; severity: string; branch: string; category: string; department: string };
export const scopeKeys = ['period', 'severity', 'branch', 'category', 'department'] as const;
export const scopeNames: Record<keyof Scope, string> = { period: 'Period', severity: 'Severity', branch: 'Branch', category: 'Category', department: 'Department' };
export const periods = ['Last 30 days', 'Last 90 days', 'This year'];
export const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low'];
export const categories: Category[] = ['Operational', 'Cybersecurity', 'Internal control', 'Customer complaint', 'Fraud', 'Compliance'];

export const readScope = (p: URLSearchParams): Scope => Object.fromEntries(scopeKeys.map((k) => [k, p.get(k) ?? ''])) as Scope;

/** Active filters other than the period, as "Severity: High". */
export const activeFilters = (s: Scope) =>
  scopeKeys.filter((k) => k !== 'period' && s[k]).map((k) => ({ key: k, label: `${scopeNames[k]}: ${s[k]}` }));

/** Reports use whole months ("Last 6 months" = 1 Jul to today on 10 Dec); links from Reports carry them here. */
export const monthStart = (now: string, back: number) => {
  const y = +now.slice(0, 4);
  const m = +now.slice(5, 7) - 1 - back;
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 10);
};
const periodStart = (period: string, now: string) =>
  /^Last (\d+) months$/.test(period)
    ? monthStart(now, Number(period.match(/\d+/)![0]) - 1)
    : period === 'Last 30 days' ? addDays(now.slice(0, 10), -30) : period === 'Last 90 days' ? addDays(now.slice(0, 10), -90) : period === 'This year' ? `${now.slice(0, 4)}-01-01` : '';

export function inScope(i: Incident, s: Scope, now: string) {
  if (s.severity && i.severity !== s.severity) return false;
  if (s.branch && i.branch !== s.branch) return false;
  if (s.category && i.category !== s.category) return false;
  if (s.department && i.department !== s.department) return false;
  const from = periodStart(s.period, now);
  if (from && i.reportedAt.slice(0, 10) < from) return false;
  return true;
}

/** Query string for the register (or a copied link) with the same scope. */
export function scopeQuery(s: Scope, extra: Record<string, string> = {}) {
  const q = new URLSearchParams();
  for (const k of scopeKeys) if (s[k]) q.set(k, s[k]);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  const str = q.toString();
  return str ? `?${str}` : '';
}

export type Scoped = {
  incidents: Incident[];
  actions: Action[];
  open: Action[];
  overdue: Action[];
};

export function scoped(db: Db, me: Person, s: Scope, now: string): Scoped {
  const incidents = visibleIncidents(me, db).filter((i) => inScope(i, s, now));
  const refs = new Set(incidents.map((i) => i.ref));
  const actions = Object.values(db.actions).filter((a) => refs.has(a.incidentRef) && canViewAction(me, a));
  const open = actions.filter(isOpenAction);
  return { incidents, actions, open, overdue: open.filter((a) => isOverdue(a, now)) };
}

/** Overdue first (most days late first), then by due date. */
export const byUrgency = (now: string) => (a: Action, b: Action) => daysOverdue(b, now) - daysOverdue(a, now) || a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id);

export function groups(incidents: Incident[]) {
  const c = { Open: 0, 'Under investigation': 0, Closed: 0 };
  for (const i of incidents) c[summaryGroup(i.status)]++;
  return c;
}

/** Overdue a week ago, counting only actions that existed then: the "+4 this week" change. */
export function overdueWeekAgo(actions: Action[], now: string) {
  const then = `${addDays(now.slice(0, 10), -7)}T${now.slice(11)}`;
  return actions.filter((a) => a.createdAt <= then && isOverdue(a, then)).length;
}

export type DeptRow = { department: Department; headId: string; open: number; overdue: Action[]; oldest: number };

export function departmentRows(s: Scoped, now: string): DeptRow[] {
  return departments
    .map((d) => {
      const open = s.open.filter((a) => a.department === d.name);
      const overdue = open.filter((a) => isOverdue(a, now)).sort(byUrgency(now));
      return { department: d.name, headId: d.headId, open: open.length, overdue, oldest: overdue.length ? daysOverdue(overdue[0], now) : 0 };
    })
    .sort((a, b) => b.overdue.length - a.overdue.length || b.oldest - a.oldest || b.open - a.open);
}

/** Rolling 7-day windows ending today, oldest first. */
export function weekly(incidents: Incident[], now: string, weeks = 12) {
  const today = now.slice(0, 10);
  return Array.from({ length: weeks }, (_, k) => {
    const end = addDays(today, -7 * (weeks - 1 - k));
    const start = addDays(end, -6);
    return { start, end, count: incidents.filter((i) => i.reportedAt.slice(0, 10) >= start && i.reportedAt.slice(0, 10) <= end).length };
  });
}

export const countBy = <K extends string>(incidents: Incident[], keys: readonly K[], get: (i: Incident) => K | null) =>
  keys.map((k) => ({ key: k, count: incidents.filter((i) => get(i) === k).length }));

/** "3 working days" from now, skipping Saturday and Sunday (T01 Reply by). */
export function workingDaysFrom(now: string, n: number) {
  let d = now.slice(0, 10);
  while (n > 0) {
    d = addDays(d, 1);
    const day = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) n--;
  }
  return d;
}

export type RequestState = 'Awaiting reply' | 'Reply received' | 'Reply overdue';
export const requestState = (r: { reply?: unknown; replyBy: string }, now: string): RequestState =>
  r.reply ? 'Reply received' : now.slice(0, 10) > r.replyBy ? 'Reply overdue' : 'Awaiting reply';

/** Escalations sent to this person on incidents that are still open. */
export const escalatedTo = (db: Db, me: Person) =>
  Object.values(db.incidents)
    .filter((i) => i.escalation?.recipients.includes(me.id) && i.status !== 'Closed')
    .sort((a, b) => b.escalation!.at.localeCompare(a.escalation!.at));

export const headOf = (d: Department) => person(departments.find((x) => x.name === d)!.headId);
