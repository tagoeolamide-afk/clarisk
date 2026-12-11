// P8 data arithmetic check: at every journey's moment, the records are consistent and every figure on screen adds up.
import { describe, expect, it } from 'vitest';
import { journeys, journeyDb } from './scenarios';
import { person, departments } from '../domain/people';
import { isOpenAction, isOverdue, summaryGroup } from '../domain/derive';
import { departmentRows, groups, scoped } from '../features/monitor/metrics';
import { buildQueue } from '../features/review/queue';
import type { Scope } from '../features/monitor/metrics';

const all: Scope = { period: '', severity: '', branch: '', category: '', department: '' };

for (const j of journeys) {
  describe(`${j.id} · ${j.label} (${j.now})`, () => {
    const db = journeyDb(j.id);
    const now = j.now;
    const incidents = Object.values(db.incidents);
    const actions = Object.values(db.actions);
    const problems: string[] = [];
    const check = (ok: boolean, msg: string) => !ok && problems.push(msg);

    it('records are in time order and nothing is in the future', () => {
      for (const i of incidents) {
        check(i.occurredAt <= i.reportedAt, `${i.ref} occurred after it was reported`);
        check(i.reportedAt <= now, `${i.ref} reported in the future (${i.reportedAt})`);
        if (i.triagedAt) check(i.reportedAt <= i.triagedAt && i.triagedAt <= now, `${i.ref} triage time`);
        if (i.closure) check(i.closure.at <= now && (!i.triagedAt || i.triagedAt <= i.closure.at), `${i.ref} closure time`);
        if (i.escalation) check(i.escalation.at <= now && i.reportedAt <= i.escalation.at, `${i.ref} escalation time`);
      }
      for (const a of actions) {
        const i = db.incidents[a.incidentRef];
        check(!!i, `${a.id} belongs to a missing incident`);
        if (!i) continue;
        check(a.createdAt <= now && (!i.triagedAt || i.triagedAt <= a.createdAt), `${a.id} created ${a.createdAt}, before triage or in the future`);
        check(a.dueDate >= a.createdAt.slice(0, 10), `${a.id} due before it was created`);
        let prev = a.createdAt;
        for (const e of a.evidence) {
          check(e.submittedAt >= prev && e.submittedAt <= now, `${a.id} v${e.v} submitted out of order`);
          if (e.decision) check(e.decision.at >= e.submittedAt && e.decision.at <= now, `${a.id} v${e.v} decided out of order`);
          prev = e.decision?.at ?? e.submittedAt;
        }
      }
      const times = db.audit.map((e) => e.at);
      check(times.every((t) => t <= now), 'an audit entry is in the future');
      expect(problems).toEqual([]);
    });

    it('incident and action statuses agree', () => {
      for (const i of incidents) {
        const acts = actions.filter((a) => a.incidentRef === i.ref);
        const open = acts.filter(isOpenAction);
        if (i.status === 'Reported' || i.status === 'In triage') check(acts.length === 0 && !i.investigatorId === (i.status === 'Reported' || !i.investigatorId), `${i.ref} ${i.status} but has actions or an investigator`);
        if (i.status === 'Remediation') check(open.length > 0, `${i.ref} in Remediation with no open action`);
        if (i.status === 'Pending closure') check(open.length === 0 && acts.some((a) => a.status === 'Approved'), `${i.ref} Pending closure but actions are open or none approved`);
        if (i.status === 'Closed') check(open.length === 0 && !!i.closure, `${i.ref} Closed with open actions or no closure record`);
        if (i.status !== 'Reported' && i.status !== 'In triage') check(!!i.category && !!i.severity && !!i.investigatorId, `${i.ref} past triage without category, severity or investigator`);
      }
      for (const a of actions) {
        const last = a.evidence[a.evidence.length - 1];
        if (a.status === 'Approved') check(last?.decision?.type === 'approved', `${a.id} Approved without an approval`);
        if (a.status === 'Changes requested') check(last?.decision?.type === 'returned' && !!last.decision.reason, `${a.id} returned without a reason`);
        if (a.status === 'Evidence submitted') check(!!last && !last.decision, `${a.id} Evidence submitted but no undecided version`);
        check(person(a.ownerId).id === a.ownerId && person(a.reviewerId).id === a.reviewerId, `${a.id} owner or reviewer unknown`);
        check(a.ownerId !== a.reviewerId, `${a.id} owner reviews their own action`);
      }
      expect(problems).toEqual([]);
    });

    it('dashboard and queue figures add up', () => {
      const s = scoped(db, person('amaka'), all, now);
      const g = groups(s.incidents);
      expect(g.Open + g['Under investigation'] + g.Closed).toBe(s.incidents.length);
      expect(s.incidents.filter((i) => summaryGroup(i.status) === 'Closed').length).toBe(g.Closed);
      const rows = departmentRows(s, now);
      expect(rows.reduce((n, r) => n + r.overdue.length, 0)).toBe(s.overdue.length);
      expect(rows.reduce((n, r) => n + r.open, 0)).toBe(s.open.length);
      expect(s.overdue.every((a) => isOverdue(a, now))).toBe(true);
      expect(new Set(actions.map((a) => a.department)).size).toBeLessThanOrEqual(departments.length);
      const q = buildQueue(db, person('amaka'), now);
      expect(q.triage.length).toBe(incidents.filter((i) => i.status === 'Reported' || i.status === 'In triage').length);
      expect(q.closure.length).toBe(incidents.filter((i) => i.status === 'Pending closure').length);
    });
  });
}
