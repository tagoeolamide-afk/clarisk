// IA §4: data scope (4.2), the permission matrix (4.3) and segregation of duties (4.1).
import { describe, expect, it } from 'vitest';
import { can, canViewAction, viewLevel, visibleIncidents, type Permission } from './access';
import { person, type Role } from './people';
import { after } from '../data/scenarios';

const db = after('action'); // INC-0042 in Remediation with ACT-0042-1 (David, IT; reviewer Amaka)
const inc42 = db.incidents['INC-0042']; // Operations, reported by Chidi, investigator Amaka
const inc36 = db.incidents['INC-0036']; // IT, investigator Amaka
const act = db.actions['ACT-0042-1'];
const as = (id: string) => person(id);

/** The matrix rows that don't depend on a record, one value per role. */
const flat: [Permission, Record<Role, boolean>][] = [
  ['incident.create', { employee: true, actionOwner: true, deptHead: true, riskOfficer: true, executive: true, admin: true }],
  ['incident.triage', { employee: false, actionOwner: false, deptHead: false, riskOfficer: true, executive: false, admin: false }],
  ['incident.classify', { employee: false, actionOwner: false, deptHead: false, riskOfficer: true, executive: false, admin: false }],
  ['incident.changeSeverity', { employee: false, actionOwner: false, deptHead: false, riskOfficer: true, executive: false, admin: false }],
  ['incident.assignInvestigator', { employee: false, actionOwner: false, deptHead: false, riskOfficer: true, executive: false, admin: false }],
  ['incident.close', { employee: false, actionOwner: false, deptHead: false, riskOfficer: true, executive: false, admin: false }],
  ['ai.review', { employee: false, actionOwner: false, deptHead: false, riskOfficer: true, executive: false, admin: false }],
  ['analytics.view', { employee: false, actionOwner: false, deptHead: true, riskOfficer: true, executive: true, admin: false }],
  ['admin.configure', { employee: false, actionOwner: false, deptHead: false, riskOfficer: false, executive: false, admin: true }],
];
const byRole: Record<Role, string> = { employee: 'chidi', actionOwner: 'david', deptHead: 'grace', riskOfficer: 'amaka', executive: 'samuel', admin: 'kemi' };

describe('permission matrix (IA §4.3)', () => {
  for (const [perm, row] of flat)
    for (const role of Object.keys(row) as Role[])
      it(`${role} ${row[role] ? 'can' : 'cannot'} ${perm}`, () => expect(can(as(byRole[role]), perm, { incident: inc42, db })).toBe(row[role]));
});

describe('data scope (IA §4.2)', () => {
  it('employee sees only their own report, as the reporter view', () => {
    expect(viewLevel(as('chidi'), inc42, db)).toBe('own');
    expect(viewLevel(as('chidi'), inc36, db)).toBe('none');
    expect(visibleIncidents(as('chidi'), db)).toHaveLength(0);
  });
  it('risk officer sees everything, with investigation', () => {
    expect(viewLevel(as('amaka'), inc36, db)).toBe('full');
    expect(visibleIncidents(as('amaka'), db)).toHaveLength(154);
  });
  it('department head sees their department without investigation, and nothing outside it', () => {
    expect(viewLevel(as('grace'), inc42, db)).toBe('summary');
    expect(viewLevel(as('grace'), inc36, db)).toBe('none');
  });
  it('a head assigned as investigator would see the investigation', () => {
    expect(can(as('grace'), 'investigation.view', { incident: { ...inc42, investigatorId: 'grace' } })).toBe(true);
  });
  it('executive sees every incident as a summary, never the investigation', () => {
    expect(viewLevel(as('samuel'), inc36, db)).toBe('summary');
    expect(visibleIncidents(as('samuel'), db)).toHaveLength(154);
  });
  it('action owner sees the summary of incidents linked to their action, nothing else', () => {
    expect(viewLevel(as('david'), inc42, db)).toBe('summary');
    expect(viewLevel(as('david'), inc36, db)).toBe('none');
  });
  it('admin sees no incident content', () => {
    expect(viewLevel(as('kemi'), inc42, db)).toBe('none');
    expect(visibleIncidents(as('kemi'), db)).toHaveLength(0);
  });
  it('actions: owner, reviewer, risk officers, executives and the owning department see them', () => {
    expect(['david', 'amaka', 'samuel'].map((id) => canViewAction(as(id), act))).toEqual([true, true, true]);
    expect(canViewAction(as('chidi'), act)).toBe(false);
    expect(canViewAction(as('grace'), act)).toBe(false); // IT action, Operations head
    expect(canViewAction(as('kunle'), act)).toBe(true); // Head of IT
  });
});

describe('record-dependent permissions', () => {
  it('only the assigned investigator edits findings and the root cause', () => {
    expect(can(as('amaka'), 'investigation.editFindings', { incident: inc42 })).toBe(true);
    expect(can(as('ngozi'), 'investigation.editFindings', { incident: inc42 })).toBe(false);
    expect(can(as('amaka'), 'investigation.addRootCause', { incident: inc42 })).toBe(true);
  });
  it('heads create actions and escalate only in their department', () => {
    expect(can(as('grace'), 'action.create', { incident: inc42 })).toBe(true);
    expect(can(as('grace'), 'action.create', { incident: inc36 })).toBe(false);
    expect(can(as('grace'), 'incident.escalate', { incident: inc42 })).toBe(true);
    expect(can(as('grace'), 'incident.escalate', { incident: inc36 })).toBe(false);
  });
  it('only the owner updates and submits evidence', () => {
    expect(can(as('david'), 'evidence.submit', { action: act })).toBe(true);
    expect(can(as('amaka'), 'evidence.submit', { action: act })).toBe(false);
    expect(can(as('david'), 'action.updateOwn', { action: act })).toBe(true);
  });
  it('heads review their department’s actions; risk officers review any', () => {
    expect(can(as('kunle'), 'action.approve', { action: act })).toBe(true);
    expect(can(as('grace'), 'action.approve', { action: act })).toBe(false);
    expect(can(as('ngozi'), 'evidence.return', { action: act })).toBe(true);
  });
  it('nobody approves their own work, whatever their role (§4.1)', () => {
    const own = { ...act, ownerId: 'amaka' };
    expect(can(as('amaka'), 'action.approve', { action: own })).toBe(false);
    expect(can(as('amaka'), 'evidence.return', { action: own })).toBe(false);
    expect(can(as('david'), 'action.approve', { action: act })).toBe(false);
  });
});
