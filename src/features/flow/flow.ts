// The single end-to-end flow (D-174): report → triage → investigate → act → review → close → monitor.
// Who acts next is read from the live data, so Switch user follows whoever was actually picked.
import { person, type Role } from '../../domain/people';
import { isOpenAction } from '../../domain/derive';
import type { Db, Incident } from '../../domain/types';

/** The story starts on the morning of 2 Dec, before anything has been reported. */
export const FLOW_START = '2026-12-02T10:40';

/** The report made during this demo: the newest one reported since the flow began. */
export function flowIncident(db: Db): Incident | undefined {
  return Object.values(db.incidents)
    .filter((i) => i.reportedAt >= FLOW_START)
    .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))[0];
}

export type FlowTask = { personId: string; step: string; task: string; path: string; next: boolean };

export function flowTasks(db: Db): FlowTask[] {
  const i = flowIncident(db);
  const rows: FlowTask[] = [];
  const add = (personId: string, step: string, task: string, path: string, next = false) => {
    const had = rows.find((r) => r.personId === personId);
    if (!had) rows.push({ personId, step, task, path, next });
    else if (next && !had.next) Object.assign(had, { step, task, path, next });
  };

  if (!i) {
    add('chidi', 'Report', 'Report an incident', '/report', true);
    add('amaka', 'Triage', 'Waits for a new report', '/review');
    add('samuel', 'Monitor', 'Monitor the dashboard', '/dashboard');
    return rows;
  }
  const ref = i.ref;
  const acts = Object.values(db.actions).filter((a) => a.incidentRef === ref);
  const untriaged = i.status === 'Reported' || i.status === 'In triage';

  add(i.reportedBy, 'Report', `Follow ${ref}`, `/my-reports/${ref}`);
  add('amaka', 'Triage', untriaged ? `Triage ${ref} and assign an investigator` : 'Review queue', untriaged ? `/incidents/${ref}` : '/review', untriaged);
  if (i.investigatorId) {
    const investigating = i.status === 'Under investigation' && acts.length === 0;
    add(i.investigatorId, 'Investigate', investigating ? `Investigate ${ref} and add an action` : `Open ${ref}`, `/incidents/${ref}`, investigating);
  }
  for (const a of acts) {
    const toDo = a.status === 'Not started' || a.status === 'In progress' || a.status === 'Changes requested';
    add(a.ownerId, 'Act', toDo ? `${a.status === 'Changes requested' ? 'Resubmit' : 'Submit'} evidence for ${a.id}` : `Open ${a.id}`, `/actions/${a.id}`, toDo);
    if (a.status === 'Evidence submitted') add(a.reviewerId, 'Review', `Review the evidence for ${a.id}`, `/actions/${a.id}`, true);
  }
  if (i.status === 'Pending closure') {
    const closer = i.investigatorId && person(i.investigatorId).role === 'riskOfficer' ? i.investigatorId : 'amaka';
    add(closer, 'Close', `Close ${ref}`, `/incidents/${ref}`, true);
  }
  add('samuel', 'Monitor', 'Monitor the dashboard', '/dashboard', i.status === 'Closed' && !acts.some(isOpenAction));
  return rows;
}

/** "Try a restricted page": one address per role that the role may not open (TC06 part B). */
export const restrictedFor: Record<Role, { path: string; label: string }> = {
  employee: { path: '/my-reports/INC-0040', label: 'Another person’s report (INC-0040)' },
  actionOwner: { path: '/incidents/INC-0036', label: 'An incident not linked to your actions (INC-0036)' },
  deptHead: { path: '/incidents/INC-0036', label: 'An incident in another department (INC-0036)' },
  riskOfficer: { path: '/admin', label: 'Administration' },
  executive: { path: '/review', label: 'The review queue' },
  admin: { path: '/incidents/INC-0036', label: 'An incident record (INC-0036)' },
};

export const roleOrder: Role[] = ['employee', 'riskOfficer', 'actionOwner', 'deptHead', 'executive', 'admin'];
export const roleName: Record<Role, string> = {
  employee: 'Employees',
  riskOfficer: 'Risk & compliance',
  actionOwner: 'Action owners',
  deptHead: 'Department heads',
  executive: 'Executives',
  admin: 'Administrators',
};
