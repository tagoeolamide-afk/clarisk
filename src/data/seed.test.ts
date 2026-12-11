// The approved screens' figures, checked against the data the prototype actually shows.
import { describe, expect, it } from 'vitest';
import { departmentTargets, SNAPSHOT_DAY } from './seed';
import { after, journeys, replay } from './scenarios';
import { actionsOf, daysOverdue, groupCounts, isOpenAction, isOverdue } from '../domain/derive';
import { person } from '../domain/people';
import { viewLevel } from '../domain/access';
import type { Department } from '../domain/types';

const at2Dec1700 = after('action'); // after ACT-0042-1 is created (T01, T05, T06 snapshots)
const at9Dec = after('approve'); // INC-0042 Pending closure (T01 overdue table)
const incidents = (db = at2Dec1700) => Object.values(db.incidents);
const actions = (db = at2Dec1700) => Object.values(db.actions);

describe('seed: dashboard totals (T01)', () => {
  it('by 10 Dec, 154 incidents: Open 7 (all reported in December), Under investigation 25, Closed 122 (D-173)', () => {
    expect(groupCounts(incidents())).toEqual({ total: 154, Open: 7, 'Under investigation': 25, Closed: 122 });
    expect(incidents().filter((i) => i.status === 'Reported' || i.status === 'In triage').every((i) => i.reportedAt >= '2026-12-01')).toBe(true);
  });
  it('has 12 Critical incidents, 2 still open', () => {
    const critical = incidents().filter((i) => i.severity === 'Critical');
    expect(critical).toHaveLength(12);
    expect(critical.filter((i) => i.status !== 'Closed')).toHaveLength(2);
  });
  it('has 18 overdue actions on 9 Dec across 7 departments, matching each row of the table', () => {
    const open = actions(at9Dec).filter(isOpenAction);
    expect(open.filter((a) => isOverdue(a, `${SNAPSHOT_DAY}T17:00`))).toHaveLength(18);
    for (const [dept, t] of Object.entries(departmentTargets) as [Department, (typeof departmentTargets)[Department]][]) {
      const mine = open.filter((a) => a.department === dept);
      const overdue = mine.filter((a) => isOverdue(a, `${SNAPSHOT_DAY}T17:00`));
      expect({ dept, open: mine.length, overdue: overdue.length, oldest: Math.max(0, ...overdue.map((a) => daysOverdue(a, `${SNAPSHOT_DAY}T17:00`))) }).toEqual({
        dept,
        open: t.open,
        overdue: t.overdue,
        oldest: t.oldestDays,
      });
    }
  });
});

describe('seed: drill-downs and registers', () => {
  it('High + Branch 04 is exactly 5 incidents (T01 drill-down)', () => {
    const refs = incidents().filter((i) => i.severity === 'High' && i.branch === 'Branch 04').map((i) => i.ref).sort();
    expect(refs).toEqual(['INC-0017', 'INC-0021', 'INC-0025', 'INC-0035', 'INC-0042']);
  });
  it('those 5 have 3 open actions on 5 Dec, 1 overdue (ACT-0021-2)', () => {
    const db = after('progress');
    const open = ['INC-0017', 'INC-0021', 'INC-0025', 'INC-0035', 'INC-0042'].flatMap((r) => actionsOf(db, r)).filter(isOpenAction);
    expect(open).toHaveLength(3);
    expect(open.filter((a) => isOverdue(a, '2026-12-05T10:00')).map((a) => a.id)).toEqual(['ACT-0021-2']);
  });
  it('Grace (Head of Operations) sees 35 incidents', () => {
    const grace = person('grace');
    expect(incidents().filter((i) => viewLevel(grace, i, at2Dec1700) !== 'none' && i.reportedBy !== 'grace')).toHaveLength(35);
  });
  it('Chidi has exactly two earlier reports, then INC-0042', () => {
    expect(incidents(replay(0)).filter((i) => i.reportedBy === 'chidi').map((i) => i.ref).sort()).toEqual(['INC-0011', 'INC-0027']);
    expect(incidents(after('report')).filter((i) => i.reportedBy === 'chidi')).toHaveLength(3);
  });
  it('investigator picker shows open investigations Amaka 3, Ngozi 2, Tunde 5 (T02)', () => {
    const db = after('ai-severity');
    const count = (id: string) => incidents(db).filter((i) => i.status === 'Under investigation' && i.investigatorId === id).length;
    expect([count('amaka'), count('ngozi'), count('tunde')]).toEqual([3, 2, 5]);
  });
  it('INC-0047 is the newest current reference; older records use the imported series', () => {
    const refs = incidents().map((i) => i.ref);
    expect(refs.filter((r) => /^INC-\d{4}$/.test(r))).toHaveLength(47);
    expect(refs.filter((r) => /^INC-L\d{3}$/.test(r))).toHaveLength(107);
  });
});

describe('seed: internal consistency', () => {
  it('every action is reviewed by someone other than its owner', () => {
    for (const a of actions(at9Dec)) expect(a.reviewerId, a.id).not.toBe(a.ownerId);
  });
  it('Remediation incidents have an open action; Pending closure ones have none open', () => {
    for (const i of incidents(at9Dec)) {
      const acts = actionsOf(at9Dec, i.ref);
      if (i.status === 'Remediation') expect(acts.some(isOpenAction), i.ref).toBe(true);
      if (i.status === 'Pending closure') expect(acts.length > 0 && !acts.some(isOpenAction), i.ref).toBe(true);
    }
  });
  it('triaged incidents have category, severity and investigator; untriaged have none', () => {
    for (const i of incidents()) {
      const triaged = !['Reported', 'In triage'].includes(i.status);
      expect(!!(i.category && i.severity && i.investigatorId), i.ref).toBe(triaged);
    }
  });
  it('actions only exist on incidents with a root cause', () => {
    for (const a of actions(at9Dec)) expect(at9Dec.incidents[a.incidentRef].investigation.rootCause, a.id).toBeTruthy();
  });
  it('closed incidents have an outcome and closure record', () => {
    for (const i of incidents().filter((x) => x.status === 'Closed')) expect(i.outcome && i.closure, i.ref).toBeTruthy();
  });
  it('the seed is identical every time it is built', () => {
    expect(JSON.stringify(replay(0))).toBe(JSON.stringify(replay(0)));
  });
});

describe('story replay (journeys)', () => {
  it('runs every step through the real rules', () => {
    expect(() => after('close')).not.toThrow();
  });
  it('INC-0042 follows the approved timeline', () => {
    const end = after('close');
    const i = end.incidents['INC-0042'];
    expect(i).toMatchObject({ status: 'Closed', outcome: 'Resolved', category: 'Operational', severity: 'High', investigatorId: 'amaka', reportedBy: 'chidi' });
    expect(i.investigation.rootCause?.state).toBe('Confirmed');
    const a = end.actions['ACT-0042-1'];
    expect(a.status).toBe('Approved');
    expect(a.evidence.map((v) => v.decision?.type)).toEqual(['returned', 'approved']);
    const trail = end.audit.filter((e) => e.ref === 'INC-0042').map((e) => e.type);
    expect(trail).toEqual([
      'incident.reported',
      'incident.triage_started',
      'ai.accepted',
      'ai.accepted',
      'incident.triaged',
      'investigation.file_added',
      'investigation.updated',
      'root_cause.recorded',
      'action.created',
      'action.progress_updated',
      'incident.info_added',
      'action.progress_updated',
      'evidence.submitted',
      'evidence.returned',
      'action.progress_updated',
      'evidence.submitted',
      'action.approved',
      'incident.ready_for_closure',
      'incident.closed',
    ]);
  });
  it('Chidi added information on 3 Dec and has an unsent draft from 4 Dec (My Reports frames)', () => {
    const db = after('draft');
    expect(db.incidents['INC-0042'].addedInfo[0]).toMatchObject({ at: '2026-12-03T09:12' });
    expect(db.drafts.chidi).toMatchObject({ savedAt: '2026-12-04T09:40', values: { title: 'ATM retained a customer’s card' } });
  });
  it('each journey opens in the state its screen expects', () => {
    const at = (id: string) => replay(journeys.find((j) => j.id === id)!.steps);
    expect(at('J1').incidents['INC-0042']).toBeUndefined();
    expect(at('J2').incidents['INC-0042'].status).toBe('Reported');
    expect(at('J7').incidents['INC-0042'].ai.filter((s) => s.state === 'awaiting')).toHaveLength(5);
    expect(at('J8').incidents['INC-0036'].escalation).toBeUndefined();
    expect(at('J3').incidents['INC-0042'].status).toBe('Under investigation');
    expect(at('J4').actions['ACT-0042-1'].status).toBe('Evidence submitted');
    expect(at('J5').incidents['INC-0042'].status).toBe('Pending closure');
  });
});
