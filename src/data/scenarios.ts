// The demo journeys (D-157). Each one is the seed plus the INC-0042 story replayed through the real rules
// up to a point, so every journey's data is exactly what the previous journey would have produced.
import * as L from '../domain/lifecycle';
import { person } from '../domain/people';
import { isOverdue } from '../domain/derive';
import type { Db, Result } from '../domain/types';
import { buildSeed } from './seed';
import {
  STORY_ACTION as A,
  STORY_REF as R,
  action0042,
  closure0042,
  escalation0036,
  findings0042,
  keyEvents0042,
  report0042,
  returnReason0042,
  approveComment0042,
  rootCause0042,
  suggestFor,
  addedInfo0042,
  draftAtm,
  requestOps,
} from './story';

type Step = { id: string; at: string; by: string; run: (db: Db, now: string) => Result };

const ai = (db: Db, field: string) => db.incidents[R].ai.find((s) => s.field === field)!.id;

/** The story in time order. Each step uses the same commands the screens call. */
export const storySteps: Step[] = [
  { id: 'report', at: '2026-12-02T10:42', by: 'chidi', run: (db, t) => L.submitReport(db, person('chidi'), t, report0042, suggestFor(report0042)) },
  { id: 'triage-start', at: '2026-12-02T10:50', by: 'amaka', run: (db, t) => L.startTriage(db, person('amaka'), t, R) },
  { id: 'ai-category', at: '2026-12-02T10:56', by: 'amaka', run: (db, t) => L.decideSuggestion(db, person('amaka'), t, R, ai(db, 'category'), { decision: 'accept' }) },
  { id: 'ai-severity', at: '2026-12-02T10:57', by: 'amaka', run: (db, t) => L.decideSuggestion(db, person('amaka'), t, R, ai(db, 'severity'), { decision: 'accept' }) },
  { id: 'triage', at: '2026-12-02T10:58', by: 'amaka', run: (db, t) => L.confirmTriage(db, person('amaka'), t, R, { category: 'Operational', severity: 'High', investigatorId: 'amaka' }) },
  { id: 'escalate-0036', at: '2026-12-02T11:20', by: 'amaka', run: (db, t) => L.escalate(db, person('amaka'), t, 'INC-0036', escalation0036) },
  { id: 'ack-0036', at: '2026-12-02T11:45', by: 'samuel', run: (db, t) => L.acknowledgeEscalation(db, person('samuel'), t, 'INC-0036') },
  { id: 'inv-file', at: '2026-12-02T15:18', by: 'amaka', run: (db, t) => L.addInvestigationFile(db, person('amaka'), t, R, [{ name: 'switch-change-log-1dec.xlsx', size: 86_016 }]) },
  { id: 'findings', at: '2026-12-02T15:20', by: 'amaka', run: (db, t) => L.recordInvestigation(db, person('amaka'), t, R, { findings: findings0042, keyEvents: keyEvents0042 }) },
  { id: 'root-cause', at: '2026-12-02T15:24', by: 'amaka', run: (db, t) => L.recordInvestigation(db, person('amaka'), t, R, { rootCause: { text: rootCause0042, state: 'Suspected' } }) },
  { id: 'action', at: '2026-12-02T15:30', by: 'amaka', run: (db, t) => L.createAction(db, person('amaka'), t, R, action0042) },
  { id: 'progress', at: '2026-12-03T09:10', by: 'david', run: (db, t) => L.updateProgress(db, person('david'), t, A, 'Started work. Comparing the 1 Dec change with the previous configuration.') },
  { id: 'add-info', at: '2026-12-03T09:12', by: 'chidi', run: (db, t) => L.addInformation(db, person('chidi'), t, R, addedInfo0042) },
  { id: 'draft', at: '2026-12-04T09:40', by: 'chidi', run: (db, t) => L.saveDraft(db, person('chidi'), t, draftAtm) },
  { id: 'progress-2', at: '2026-12-05T11:19', by: 'david', run: (db, t) => L.updateProgress(db, person('david'), t, A, 'Configuration restored in production.') },
  { id: 'v1', at: '2026-12-05T11:20', by: 'david', run: (db, t) => L.submitEvidence(db, person('david'), t, A, { files: [{ name: 'config-screen-5dec.png', size: 430_080 }], note: 'Configuration restored; screenshot attached.' }) },
  { id: 'return-v1', at: '2026-12-05T16:05', by: 'amaka', run: (db, t) => L.returnEvidence(db, person('amaka'), t, A, returnReason0042, [true, false, false]) },
  { id: 'progress-3', at: '2026-12-08T10:29', by: 'david', run: (db, t) => L.updateProgress(db, person('david'), t, A, 'Submitted test transaction results and the updated checklist.') },
  { id: 'v2', at: '2026-12-08T10:30', by: 'david', run: (db, t) => L.submitEvidence(db, person('david'), t, A, { files: [{ name: 'test-transactions-8dec.xlsx', size: 47_104 }], note: 'Ran 10 test transfers after the restore and all completed. The change checklist now includes a rollback test.' }) },
  { id: 'approve', at: '2026-12-08T14:10', by: 'amaka', run: (db, t) => L.approveAction(db, person('amaka'), t, A, { comment: approveComment0042, criteria: [true, true, true] }) },
  {
    id: 'request-ops',
    at: '2026-12-09T17:20',
    by: 'samuel',
    run: (db, t) =>
      L.requestUpdate(db, person('samuel'), t, {
        department: 'Operations',
        headId: 'grace',
        actionIds: Object.values(db.actions)
          .filter((a) => a.department === 'Operations' && isOverdue(a, t))
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .map((a) => a.id),
        message: requestOps,
        replyBy: '2026-12-14',
      }),
  },
  { id: 'close', at: '2026-12-10T15:30', by: 'amaka', run: (db, t) => L.closeIncident(db, person('amaka'), t, R, closure0042) },
];

export type JourneyId = 'J1' | 'J2' | 'J3' | 'J4' | 'J5' | 'J6' | 'J7' | 'J8' | 'J9' | 'J10' | 'J11' | 'J12';
export type Journey = { id: JourneyId; label: string; personId: string; now: string; steps: number; path: string };

/** How many story steps have run once step `id` has happened. */
export const stepsTo = (id: string) => {
  const i = storySteps.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`No story step ${id}`);
  return i + 1;
};

/** `steps`: how many story steps have happened when the journey opens. */
export const journeys: Journey[] = [
  { id: 'J1', label: 'Report an incident', personId: 'chidi', now: '2026-12-02T10:40', steps: 0, path: '/report' },
  { id: 'J2', label: 'Triage a new report', personId: 'amaka', now: '2026-12-02T10:48', steps: stepsTo('report'), path: '/review' },
  { id: 'J7', label: 'Review AI suggestions', personId: 'amaka', now: '2026-12-02T10:52', steps: stepsTo('triage-start'), path: `/incidents/${R}` },
  { id: 'J8', label: 'Escalate a critical incident', personId: 'amaka', now: '2026-12-02T11:15', steps: stepsTo('triage'), path: '/incidents/INC-0036' },
  { id: 'J3', label: 'Investigate and create an action', personId: 'amaka', now: '2026-12-02T15:00', steps: stepsTo('ack-0036'), path: `/incidents/${R}` },
  { id: 'J6', label: 'Executive dashboard', personId: 'samuel', now: '2026-12-05T10:00', steps: stepsTo('draft'), path: '/dashboard' },
  { id: 'J4', label: 'Review submitted evidence', personId: 'amaka', now: '2026-12-05T15:50', steps: stepsTo('v1'), path: `/actions/${A}` },
  { id: 'J5', label: 'Close an incident', personId: 'amaka', now: '2026-12-10T15:30', steps: stepsTo('approve'), path: `/incidents/${R}` },
  // P7: the wireframe screens (T07, T08, T10).
  { id: 'J9', label: 'My tasks after a return', personId: 'david', now: '2026-12-05T16:10', steps: stepsTo('return-v1'), path: '/tasks' },
  { id: 'J10', label: 'Reply to an update request', personId: 'grace', now: '2026-12-10T09:00', steps: stepsTo('request-ops'), path: '/tasks' },
  { id: 'J11', label: 'Explore reports', personId: 'amaka', now: '2026-12-10T16:00', steps: storySteps.length, path: '/reports' },
  { id: 'J12', label: 'Administration', personId: 'kemi', now: '2026-12-10T16:00', steps: storySteps.length, path: '/admin' },
];

export function replay(steps: number, from: Db = buildSeed()): Db {
  let db = from;
  for (const s of storySteps.slice(0, steps)) {
    const r = s.run(db, s.at);
    if (!r.ok) throw new Error(`Story step at ${s.at} by ${s.by} failed: ${r.message}`);
    db = r.db;
  }
  return db;
}

/**
 * The seed is the bank as of 10 Dec. A journey earlier than that sees it as it stood then: incidents reported
 * later, and audit entries after the demo clock, haven't happened yet (P8 data check).
 */
export function asOf(db: Db, now: string): Db {
  const later = new Set(Object.values(db.incidents).filter((i) => i.reportedAt > now).map((i) => i.ref));
  if (!later.size && db.audit.every((e) => e.at <= now)) return db;
  const kept = Object.keys(db.incidents).filter((ref) => !later.has(ref));
  // The next reference follows the newest report that exists by then (INC-0042 is reserved for the story).
  const top = Math.max(...kept.map((r) => Number(r.slice(4)) || 0), 43);
  return {
    ...db,
    nextIncident: Math.max(top + 1, 44),
    incidents: Object.fromEntries(Object.entries(db.incidents).filter(([ref]) => !later.has(ref))),
    actions: Object.fromEntries(Object.entries(db.actions).filter(([, a]) => !later.has(a.incidentRef))),
    patterns: db.patterns.map((p) => ({ ...p, refs: p.refs.filter((r) => !later.has(r)) })),
    audit: db.audit.filter((e) => e.at <= now && !(e.ref && later.has(e.ref))),
  };
}

export const journeyDb = (id: JourneyId) => {
  const j = journeys.find((x) => x.id === id)!;
  return asOf(replay(j.steps), j.now);
};
/** The data once story step `id` has happened. */
export const after = (id: string) => replay(stepsTo(id));
