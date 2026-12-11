// Values that are calculated, never stored: summary group, overdue, open counts (IA §3).
import type { Action, ActionStatus, Db, Incident, IncidentStatus, SummaryGroup } from './types';
import { daysBetween, isBefore } from './time';

/** Each detailed status belongs to exactly one dashboard group, so Open + Under investigation + Closed = total. */
export const summaryGroup = (s: IncidentStatus): SummaryGroup =>
  s === 'Reported' || s === 'In triage' ? 'Open' : s === 'Closed' ? 'Closed' : 'Under investigation';

export const isOpenIncident = (i: Incident) => i.status !== 'Closed';

const terminal: ActionStatus[] = ['Approved', 'Rejected'];
export const isOpenAction = (a: Action) => !terminal.includes(a.status);

/** Overdue: due date has passed and the action is not Approved or Rejected. Shown beside the status, never instead of it. */
export const isOverdue = (a: Action, now: string) => isOpenAction(a) && isBefore(a.dueDate, now.slice(0, 10));
export const daysOverdue = (a: Action, now: string) => (isOverdue(a, now) ? daysBetween(a.dueDate, now) : 0);

export const actionsOf = (db: Db, ref: string) =>
  Object.values(db.actions)
    .filter((a) => a.incidentRef === ref)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

export function groupCounts(incidents: Incident[]) {
  const c = { total: incidents.length, Open: 0, 'Under investigation': 0, Closed: 0 } as Record<SummaryGroup | 'total', number>;
  for (const i of incidents) c[summaryGroup(i.status)]++;
  return c;
}
