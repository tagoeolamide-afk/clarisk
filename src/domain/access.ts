// Who can see and do what (IA §4.2 data scope, §4.3 permission matrix, §4.1 segregation of duties).
// The UI hides or disables what this says no to; lifecycle.ts refuses it again, so a screen can't bypass it.
// In production this lives on the server (brief handoff note); here it is the single source for both.
import type { Person, Role } from './people';
import type { Action, Db, Incident } from './types';

export type Permission =
  | 'incident.create'
  | 'incident.viewOwn'
  | 'incident.viewOthers'
  | 'investigation.view'
  | 'incident.triage'
  | 'incident.classify'
  | 'incident.changeSeverity'
  | 'incident.assignInvestigator'
  | 'investigation.editFindings'
  | 'investigation.addRootCause'
  | 'action.create'
  | 'action.updateOwn'
  | 'evidence.submit'
  | 'evidence.return'
  | 'action.approve'
  | 'action.reject'
  | 'incident.escalate'
  | 'incident.close'
  | 'ai.review'
  | 'analytics.view'
  | 'admin.configure';

type Ctx = { incident?: Incident; action?: Action; db?: Db };
type Rule = (p: Person, c: Ctx) => boolean;

const yes: Rule = () => true;
const no: Rule = () => false;
const sameDept = (p: Person, c: Ctx) => !!c.incident && c.incident.department === p.department;
const assigned = (p: Person, c: Ctx) => !!c.incident && c.incident.investigatorId === p.id;
const ownsAction = (p: Person, c: Ctx) => !!c.action && c.action.ownerId === p.id;
/** Reviewer scope: a head reviews actions in their department; nobody reviews their own evidence (§4.1). */
const reviewer = (deptOnly: boolean): Rule => (p, c) =>
  !!c.action && c.action.ownerId !== p.id && (!deptOnly || c.action.department === p.department);
/** Action owners see the summary of incidents linked to their own actions. */
const linkedByAction = (p: Person, c: Ctx) =>
  !!c.incident && !!c.db && Object.values(c.db.actions).some((a) => a.incidentRef === c.incident!.ref && a.ownerId === p.id);

/** One row per permission, one column per role, exactly as the matrix in IA §4.3. */
const matrix: Record<Permission, Record<Role, Rule>> = {
  'incident.create': { employee: yes, deptHead: yes, riskOfficer: yes, actionOwner: yes, executive: yes, admin: yes },
  'incident.viewOwn': { employee: yes, deptHead: yes, riskOfficer: yes, actionOwner: yes, executive: yes, admin: yes },
  'incident.viewOthers': { employee: no, deptHead: sameDept, riskOfficer: yes, actionOwner: linkedByAction, executive: yes, admin: no },
  'investigation.view': { employee: no, deptHead: assigned, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'incident.triage': { employee: no, deptHead: no, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'incident.classify': { employee: no, deptHead: no, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'incident.changeSeverity': { employee: no, deptHead: no, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'incident.assignInvestigator': { employee: no, deptHead: no, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'investigation.editFindings': { employee: no, deptHead: no, riskOfficer: assigned, actionOwner: no, executive: no, admin: no },
  'investigation.addRootCause': { employee: no, deptHead: no, riskOfficer: assigned, actionOwner: no, executive: no, admin: no },
  'action.create': { employee: no, deptHead: sameDept, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'action.updateOwn': { employee: ownsAction, deptHead: ownsAction, riskOfficer: ownsAction, actionOwner: ownsAction, executive: ownsAction, admin: ownsAction },
  'evidence.submit': { employee: ownsAction, deptHead: ownsAction, riskOfficer: ownsAction, actionOwner: ownsAction, executive: ownsAction, admin: ownsAction },
  'evidence.return': { employee: no, deptHead: reviewer(true), riskOfficer: reviewer(false), actionOwner: no, executive: no, admin: no },
  'action.approve': { employee: no, deptHead: reviewer(true), riskOfficer: reviewer(false), actionOwner: no, executive: no, admin: no },
  'action.reject': { employee: no, deptHead: reviewer(true), riskOfficer: reviewer(false), actionOwner: no, executive: no, admin: no },
  'incident.escalate': { employee: no, deptHead: sameDept, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'incident.close': { employee: no, deptHead: no, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'ai.review': { employee: no, deptHead: no, riskOfficer: yes, actionOwner: no, executive: no, admin: no },
  'analytics.view': { employee: no, deptHead: yes, riskOfficer: yes, actionOwner: no, executive: yes, admin: no },
  'admin.configure': { employee: no, deptHead: no, riskOfficer: no, actionOwner: no, executive: no, admin: yes },
};

export function can(p: Person, perm: Permission, ctx: Ctx = {}): boolean {
  return matrix[perm][p.role](p, ctx);
}

/**
 * How much of an incident a person may see (IA §4.2):
 * - full: everything, including the Investigation tab
 * - summary: the record without investigation content (executive, head, linked action owner)
 * - own: the reporter's status track (My reports)
 * - none: Access restricted; nothing about the record is loaded or shown
 */
export type ViewLevel = 'full' | 'summary' | 'own' | 'none';

export function viewLevel(p: Person, incident: Incident, db?: Db): ViewLevel {
  const ctx = { incident, db };
  if (can(p, 'incident.viewOthers', ctx)) return can(p, 'investigation.view', ctx) ? 'full' : 'summary';
  if (incident.reportedBy === p.id) return 'own';
  return 'none';
}

export const canSeeInvestigation = (p: Person, incident: Incident) => can(p, 'investigation.view', { incident });

/** Actions: owner and reviewer always; risk officers all; heads their department; executives a read-only summary. */
export function canViewAction(p: Person, action: Action): boolean {
  if (action.ownerId === p.id || action.reviewerId === p.id) return true;
  if (p.role === 'riskOfficer' || p.role === 'executive') return true;
  if (p.role === 'deptHead') return action.department === p.department;
  return false;
}

/** The list selector every screen uses: a screen never receives a record its viewer can't see (TC06). */
export const visibleIncidents = (p: Person, db: Db) =>
  Object.values(db.incidents).filter((i) => viewLevel(p, i, db) === 'full' || viewLevel(p, i, db) === 'summary');
export const ownReports = (p: Person, db: Db) => Object.values(db.incidents).filter((i) => i.reportedBy === p.id);
