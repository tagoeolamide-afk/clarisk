// T08 Reports: the numbers behind the explorer, breakdown table and insights. Pure and unit-tested, and built on the
// same scope rules as the dashboard and register, so the same filter gives the same numbers everywhere (D-094).
import { daysBetween, formatTime } from '../../domain/time';
import { daysOverdue, isOpenIncident, isOverdue } from '../../domain/derive';
import type { Db, Incident, InsightDecision } from '../../domain/types';
import { monthStart } from '../monitor/metrics';

export type Dim = 'category' | 'branch' | 'severity';
export type RScope = { period: string; severity: string; branch: string };
export const periods = ['Last 3 months', 'Last 6 months', 'Last 12 months'];
export const DEFAULT_PERIOD = 'Last 6 months';
/** "Not yet classified": the reporter chose Not sure and triage hasn't set a category, so every incident is counted. */
export const UNCLASSIFIED = 'Not yet classified';
export const categoryOrder = ['Operational', 'Cybersecurity', 'Fraud', 'Internal control', 'Compliance', 'Customer complaint', UNCLASSIFIED];
export const severityOrder = ['Critical', 'High', 'Medium', 'Low', 'Not set'];
export const OTHER = 'Other branches';

export const readRScope = (p: URLSearchParams): RScope => ({ period: p.get('period') || DEFAULT_PERIOD, severity: p.get('severity') ?? '', branch: p.get('branch') ?? '' });
const monthCount = (period: string) => Number(period.match(/\d+/)?.[0] ?? 6);

/** "2026-07" … "2026-12" for Last 6 months on 10 Dec. `offset` shifts the window back by whole periods. */
export function monthsOf(period: string, now: string, offset = 0): string[] {
  const n = monthCount(period);
  return Array.from({ length: n }, (_, k) => monthStart(now, n * (offset + 1) - 1 - k).slice(0, 7));
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ordinal = (d: number) => `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`;
/** "Jul", or "Dec (to 10th)" for the month still running. */
export const monthLabel = (m: string, now: string) => `${MON[+m.slice(5, 7) - 1]}${m === now.slice(0, 7) ? ` (to ${ordinal(+now.slice(8, 10))})` : ''}`;
export const shortMonth = (m: string) => MON[+m.slice(5, 7) - 1];

export const matches = (i: Incident, s: RScope) => (!s.severity || i.severity === s.severity) && (!s.branch || i.branch === s.branch);
export const keyOf = (i: Incident, dim: Dim) => (dim === 'category' ? (i.category ?? (i.reporterCategory === 'Not sure' ? UNCLASSIFIED : i.reporterCategory)) : dim === 'severity' ? i.severity ?? 'Not set' : i.branch);

/** The series stacked in each bar. Branches: the top 5 in this view, the rest together. */
export function seriesKeys(list: Incident[], dim: Dim): string[] {
  if (dim === 'category') return categoryOrder.filter((c) => list.some((i) => keyOf(i, dim) === c));
  if (dim === 'severity') return severityOrder.filter((c) => list.some((i) => keyOf(i, dim) === c));
  const counts = new Map<string, number>();
  for (const i of list) counts.set(i.branch, (counts.get(i.branch) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([b]) => b);
  return ranked.length > 6 ? [...ranked.slice(0, 5), OTHER] : ranked;
}
const bucket = (i: Incident, dim: Dim, keys: string[]) => {
  const k = keyOf(i, dim);
  return keys.includes(k) ? k : OTHER;
};

export type MonthBar = { month: string; total: number; parts: Record<string, number> };
export function monthly(list: Incident[], months: string[], dim: Dim, keys: string[]): MonthBar[] {
  return months.map((m) => {
    const inMonth = list.filter((i) => i.reportedAt.startsWith(m));
    const parts = Object.fromEntries(keys.map((k) => [k, 0]));
    for (const i of inMonth) parts[bucket(i, dim, keys)] += 1;
    return { month: m, total: inMonth.length, parts };
  });
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

export type BreakdownRow = { key: string; incidents: number; share: number; notClosed: number; medianDays: number | null; qPrev: number; qNow: number };

/**
 * One row per value of the dimension. Change compares the last 3 months with the 3 before (quarter on quarter),
 * counted over the same filters whatever the period, so it is stated the same way on every view (D-101).
 */
export function breakdown(inPeriod: Incident[], filtered: Incident[], dim: Dim, now: string): BreakdownRow[] {
  const keys = dim === 'branch' ? [...new Set(inPeriod.map((i) => i.branch))] : seriesKeys(inPeriod, dim);
  const qNow = monthsOf('Last 3 months', now);
  const qPrev = monthsOf('Last 3 months', now, 1);
  const inMonths = (i: Incident, ms: string[]) => ms.includes(i.reportedAt.slice(0, 7));
  return keys
    .map((k) => {
      const rows = inPeriod.filter((i) => keyOf(i, dim) === k);
      const all = filtered.filter((i) => keyOf(i, dim) === k);
      return {
        key: k,
        incidents: rows.length,
        share: inPeriod.length ? Math.round((rows.length / inPeriod.length) * 100) : 0,
        notClosed: rows.filter(isOpenIncident).length,
        medianDays: median(rows.filter((i) => i.closure).map((i) => daysBetween(i.reportedAt, i.closure!.at))),
        qPrev: all.filter((i) => inMonths(i, qPrev)).length,
        qNow: all.filter((i) => inMonths(i, qNow)).length,
      };
    })
    .filter((r) => r.incidents > 0)
    .sort((a, b) => b.incidents - a.incidents || a.key.localeCompare(b.key));
}

/** "+14 · 19 → 33", "No change · 11 → 11", "−3 · 9 → 6" (D-101: change in words, not colour alone). */
export const changeText = (r: { qPrev: number; qNow: number }) => {
  const d = r.qNow - r.qPrev;
  return `${d === 0 ? 'No change' : d > 0 ? `+${d}` : `−${-d}`} · ${r.qPrev} → ${r.qNow}`;
};

export type Insight = {
  id: string;
  text: string;
  /** fact: calculated from the records. suggested: an AI reading that a person confirms or dismisses (D-062). */
  kind: 'fact' | 'suggested';
  decision?: InsightDecision;
  evidence: { label: string; to: string };
};

/** Insights for this view only (T08 annotation 3). Dismissed suggestions are left out. */
export function insights(db: Db, inPeriod: Incident[], filtered: Incident[], scope: RScope, now: string): Insight[] {
  const out: Insight[] = [];
  const q = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(scope.severity ? { severity: scope.severity } : {}), ...(scope.branch ? { branch: scope.branch } : {}), ...extra });
    return `/incidents?${p.toString()}`;
  };
  const periodTag = { period: scope.period };
  const end = now.slice(0, 7);

  if (!inPeriod.length) return out;

  // 1. The category that rose most, quarter on quarter.
  const rows = breakdown(inPeriod, filtered, 'category', now).filter((r) => r.qNow > r.qPrev);
  const rise = rows.sort((a, b) => b.qNow - b.qPrev - (a.qNow - a.qPrev))[0];
  if (rise) {
    const qNow = monthsOf('Last 3 months', now);
    const refs = filtered.filter((i) => keyOf(i, 'category') === rise.key && qNow.includes(i.reportedAt.slice(0, 7))).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
    out.push({
      id: `rise:${rise.key}:${end}:${scope.severity}:${scope.branch}`,
      kind: 'fact',
      text: `${rise.key} incidents rose from ${rise.qPrev} to ${rise.qNow} quarter on quarter.`,
      evidence: { label: `${refs.slice(0, 3).map((i) => i.ref).join(', ')}${refs.length > 3 ? ` + ${refs.length - 3} more` : ''}`, to: q({ category: rise.key, period: 'Last 3 months' }) },
    });
  }

  // 2. A suggested reading: where High-severity incidents cluster, or what most of a filtered view has in common.
  if (!scope.branch) {
    const high = inPeriod.filter((i) => i.severity === 'High' || i.severity === 'Critical');
    const byBranch = new Map<string, number>();
    for (const i of high) byBranch.set(i.branch, (byBranch.get(i.branch) ?? 0) + 1);
    const [top] = [...byBranch.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const tie = [...byBranch.values()].filter((v) => v === top?.[1]).length > 1;
    if (top && top[1] >= 2 && !tie) {
      const months = monthCount(scope.period);
      out.push({
        id: `highbranch:${top[0]}:${scope.period}:${end}:${scope.severity}`,
        kind: 'suggested',
        text: `${top[0]} has the most High-severity incidents of any branch: ${top[1]} in ${months} months.`,
        evidence: { label: `${top[1]} incidents · open in the register`, to: `/incidents?${new URLSearchParams({ branch: top[0], ...periodTag }).toString()}` },
      });
    }
  } else {
    const [top] = breakdown(inPeriod, filtered, 'category', now);
    if (top && inPeriod.length > 1) {
      out.push({
        id: `share:${top.key}:${scope.branch}:${scope.severity}:${scope.period}:${end}`,
        kind: 'suggested',
        text: `${top.incidents} of the ${inPeriod.length} are ${top.key}.`,
        evidence: { label: inPeriod.filter((i) => keyOf(i, 'category') === top.key).slice(0, 3).map((i) => i.ref).join(', '), to: q({ category: top.key, ...periodTag }) },
      });
    }
  }

  // 3. Overdue actions on these incidents.
  const refs = new Set(inPeriod.map((i) => i.ref));
  const overdue = Object.values(db.actions).filter((a) => refs.has(a.incidentRef) && isOverdue(a, now)).sort((a, b) => daysOverdue(b, now) - daysOverdue(a, now));
  out.push({
    id: `overdue:${now.slice(0, 10)}:${scope.severity}:${scope.branch}:${scope.period}`,
    kind: 'fact',
    text: overdue.length
      ? `${overdue.length} ${overdue.length === 1 ? 'action is' : 'actions are'} overdue${overdue.length > 1 ? `; the oldest, ${overdue[0].id}, is ${daysOverdue(overdue[0], now)} days late` : `: ${overdue[0].id}, ${daysOverdue(overdue[0], now)} days late`}.`
      : 'No actions on these incidents are overdue.',
    evidence: overdue.length ? { label: `${overdue[0].id}${overdue.length > 1 ? ` + ${overdue.length - 1} more` : ''}`, to: q({ overdue: '1', sort: 'overdue', ...periodTag }) } : { label: 'Open the register', to: q(periodTag) },
  });

  return out.map((x) => ({ ...x, decision: db.insights[x.id] })).filter((x) => x.decision?.state !== 'dismissed');
}

export const asOf = (now: string) => formatTime(now, { year: false, time: false });
