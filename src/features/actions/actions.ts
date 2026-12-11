// T05 helpers: due-date wording, list tabs and groups. Pure, so they are unit-tested.
import { daysBetween, formatTime } from '../../domain/time';
import { daysOverdue, isOpenAction, isOverdue } from '../../domain/derive';
import type { Action } from '../../domain/types';

export type DueTone = 'overdue' | 'ok' | 'done';

/** "Overdue · 2 days", "On time · due in 4 days", "Completed 8 Dec · on time". */
export function dueText(a: Action, now: string): { text: string; tone: DueTone } {
  if (!isOpenAction(a)) {
    if (a.status === 'Rejected') return { text: 'Cancelled', tone: 'done' };
    const at = a.evidence[a.evidence.length - 1]?.decision?.at ?? now;
    return { text: `Completed ${formatTime(at, { year: false, time: false })} · ${at.slice(0, 10) <= a.dueDate ? 'on time' : 'late'}`, tone: 'done' };
  }
  if (isOverdue(a, now)) {
    const d = daysOverdue(a, now);
    return { text: `Overdue · ${d} ${d === 1 ? 'day' : 'days'}`, tone: 'overdue' };
  }
  const left = daysBetween(now, a.dueDate);
  return { text: left === 0 ? 'On time · due today' : left === 1 ? 'On time · due tomorrow' : `On time · due in ${left} days`, tone: 'ok' };
}

/** Relative due line in the Details rail: "In 4 days", "Today", "2 days ago". */
export function dueRelative(a: Action, now: string) {
  const left = daysBetween(now, a.dueDate);
  return left === 0 ? 'Today' : left > 0 ? `In ${left} ${left === 1 ? 'day' : 'days'}` : `${-left} ${left === -1 ? 'day' : 'days'} ago`;
}

export type ActionTab = 'all' | 'overdue' | 'review' | 'changes' | 'approved';
export const tabs: { value: ActionTab; label: string; test: (a: Action, now: string) => boolean }[] = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'overdue', label: 'Overdue', test: (a, now) => isOverdue(a, now) },
  { value: 'review', label: 'Awaiting review', test: (a) => a.status === 'Evidence submitted' },
  { value: 'changes', label: 'Changes requested', test: (a) => a.status === 'Changes requested' },
  { value: 'approved', label: 'Approved', test: (a) => a.status === 'Approved' },
];

export type ActionGroup = { key: 'overdue' | 'week' | 'later' | 'done'; title: string; sortNote: string; items: Action[] };

/** Overdue (most days first) · Due this week (≤ 7 days, soonest first) · Later · Completed (newest first). */
export function groupActions(list: Action[], now: string): ActionGroup[] {
  const open = list.filter(isOpenAction);
  const overdue = open.filter((a) => isOverdue(a, now)).sort((a, b) => daysOverdue(b, now) - daysOverdue(a, now) || a.id.localeCompare(b.id));
  const rest = open.filter((a) => !isOverdue(a, now)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
  const week = rest.filter((a) => daysBetween(now, a.dueDate) <= 7);
  const later = rest.filter((a) => daysBetween(now, a.dueDate) > 7);
  const lastDecision = (a: Action) => a.evidence[a.evidence.length - 1]?.decision?.at ?? a.createdAt;
  const done = list.filter((a) => !isOpenAction(a)).sort((a, b) => lastDecision(b).localeCompare(lastDecision(a)));
  return [
    { key: 'overdue' as const, title: 'Overdue', sortNote: 'Most days overdue first', items: overdue },
    { key: 'week' as const, title: 'Due this week', sortNote: 'Soonest first', items: week },
    { key: 'later' as const, title: 'Later', sortNote: 'Soonest first', items: later },
    { key: 'done' as const, title: 'Completed', sortNote: 'Newest first', items: done },
  ].filter((g) => g.items.length);
}
