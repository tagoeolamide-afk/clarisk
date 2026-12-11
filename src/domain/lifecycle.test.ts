// IA §3: every transition, its guard, its required fields and its audit event.
import { describe, expect, it } from 'vitest';
import * as L from './lifecycle';
import { person } from './people';
import { after, replay } from '../data/scenarios';
import { action0042, report0042, suggestFor } from '../data/story';
import type { Db, Result } from './types';

const T = '2026-12-02T12:00';
const amaka = person('amaka');
const chidi = person('chidi');
const david = person('david');
const grace = person('grace');
const samuel = person('samuel');

function ok(r: Result): Db {
  if (!r.ok) throw new Error(`Expected success, got ${r.code}: ${r.message}`);
  return r.db;
}
function err(r: Result, code: string) {
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.code).toBe(code);
}
const last = (db: Db) => db.audit[db.audit.length - 1];

describe('incident: report', () => {
  const db = replay(0);
  it('Submit → Reported, issues INC-0042 first, then INC-0044', () => {
    const a = ok(L.submitReport(db, chidi, '2026-12-02T10:42', report0042, suggestFor(report0042)));
    expect(a.incidents['INC-0042'].status).toBe('Reported');
    expect(last(a)).toMatchObject({ type: 'incident.reported', actorId: 'chidi', to: 'Reported' });
    const b = ok(L.submitReport(a, chidi, T, { ...report0042, title: 'Another one' }));
    expect(b.incidents['INC-0044']).toBeDefined();
  });
  it('AI suggestions are attached as drafts; category and severity stay unset', () => {
    const a = ok(L.submitReport(db, chidi, '2026-12-02T10:42', report0042, suggestFor(report0042)));
    expect(a.incidents['INC-0042'].ai.every((s) => s.state === 'awaiting')).toBe(true);
    expect(a.incidents['INC-0042'].category).toBeNull();
  });
  it('never changes the input', () => {
    const before = JSON.stringify(db);
    L.submitReport(db, chidi, T, report0042);
    expect(JSON.stringify(db)).toBe(before);
  });
  it('validates required fields (TC01)', () => {
    expect(L.validateReport({})).toMatchObject({ category: expect.any(String), title: expect.any(String), description: expect.any(String), occurredAt: expect.any(String), branch: expect.any(String) });
    err(L.submitReport(db, chidi, T, { ...report0042, title: ' ' }), 'precondition');
    err(L.submitReport(db, chidi, T, { ...report0042, occurredAt: '2026-12-03T09:00' }), 'precondition');
  });
  it('drafts are personal, write no audit event, and are cleared by submitting', () => {
    const d = { reporterCategory: '' as const, title: 'Draft', description: '', date: '2026-12-02', time: '', branch: 'Branch 04', location: '', evidence: [] };
    const a = ok(L.saveDraft(db, chidi, T, d));
    expect(a.drafts.chidi.savedAt).toBe(T);
    expect(a.audit).toHaveLength(db.audit.length);
    expect(ok(L.discardDraft(a, chidi)).drafts.chidi).toBeUndefined();
    expect(ok(L.submitReport(a, chidi, T, report0042)).drafts.chidi).toBeUndefined();
  });
  it('the reporter can add information; others cannot; not once closed', () => {
    const a = after('report');
    expect(ok(L.addInformation(a, chidi, T, 'INC-0042', 'Two more customers called.')).incidents['INC-0042'].addedInfo).toHaveLength(1);
    err(L.addInformation(a, david, T, 'INC-0042', 'x'), 'forbidden');
    err(L.addInformation(after('close'), chidi, T, 'INC-0042', 'x'), 'invalid_state');
  });
});

describe('incident: triage', () => {
  const reported = after('report');
  it('Reported → In triage (risk officer only)', () => {
    expect(ok(L.startTriage(reported, amaka, T, 'INC-0042')).incidents['INC-0042'].status).toBe('In triage');
    err(L.startTriage(reported, grace, T, 'INC-0042'), 'forbidden');
    err(L.startTriage(after('triage-start'), amaka, T, 'INC-0042'), 'invalid_state');
  });
  const inTriage = after('triage-start');
  const full = { category: 'Operational' as const, severity: 'High' as const, investigatorId: 'amaka' };
  it('In triage → Under investigation with category, severity and investigator', () => {
    const a = ok(L.confirmTriage(inTriage, amaka, T, 'INC-0042', full));
    expect(a.incidents['INC-0042']).toMatchObject({ status: 'Under investigation', ...full });
    expect(last(a)).toMatchObject({ type: 'incident.triaged', from: 'In triage', to: 'Under investigation' });
  });
  it('each of the three is required (TC02)', () => {
    err(L.confirmTriage(inTriage, amaka, T, 'INC-0042', { ...full, category: null }), 'precondition');
    err(L.confirmTriage(inTriage, amaka, T, 'INC-0042', { ...full, severity: null }), 'precondition');
    err(L.confirmTriage(inTriage, amaka, T, 'INC-0042', { ...full, investigatorId: null }), 'precondition');
    err(L.confirmTriage(inTriage, amaka, T, 'INC-0042', { ...full, investigatorId: 'grace' }), 'precondition');
  });
  it('cannot be confirmed from Reported', () => err(L.confirmTriage(reported, amaka, T, 'INC-0042', full), 'invalid_state'));
  it('In triage → Closed as Not an incident or Duplicate, with a reason', () => {
    const a = ok(L.closeAtTriage(inTriage, amaka, T, 'INC-0042', 'Duplicate', 'Same as INC-0038'));
    expect(a.incidents['INC-0042']).toMatchObject({ status: 'Closed', outcome: 'Duplicate' });
    err(L.closeAtTriage(inTriage, amaka, T, 'INC-0042', 'Not an incident', ' '), 'precondition');
    err(L.closeAtTriage(inTriage, grace, T, 'INC-0042', 'Duplicate', 'x'), 'forbidden');
  });
});

describe('AI suggestions (TC07)', () => {
  const db = after('triage-start');
  const id = (field: string) => db.incidents['INC-0042'].ai.find((s) => s.field === field)!.id;
  it('accept records the decision and the person', () => {
    const a = ok(L.decideSuggestion(db, amaka, T, 'INC-0042', id('summary'), { decision: 'accept' }));
    expect(a.incidents['INC-0042'].ai.find((s) => s.field === 'summary')).toMatchObject({ state: 'accepted', decidedBy: 'amaka' });
    expect(last(a).type).toBe('ai.accepted');
  });
  it('edit keeps the person’s value, never the AI’s', () => {
    const a = ok(L.decideSuggestion(db, amaka, T, 'INC-0042', id('summary'), { decision: 'edit', value: 'A switch configuration change stopped transfers.' }));
    expect(a.incidents['INC-0042'].summary).toBe('A switch configuration change stopped transfers.');
  });
  it('reject needs a reason, and leaves the record unchanged', () => {
    err(L.decideSuggestion(db, amaka, T, 'INC-0042', id('summary'), { decision: 'reject', reason: '' }), 'precondition');
    const a = ok(L.decideSuggestion(db, amaka, T, 'INC-0042', id('summary'), { decision: 'reject', reason: 'It was the switch, not the network.' }));
    expect(a.incidents['INC-0042'].summary).toBeUndefined();
    expect(last(a)).toMatchObject({ type: 'ai.rejected', reason: 'It was the switch, not the network.' });
  });
  it('accepting recurrence links the similar incidents', () => {
    const a = ok(L.decideSuggestion(db, amaka, T, 'INC-0042', id('recurrence'), { decision: 'accept' }));
    expect(a.incidents['INC-0042'].related).toEqual(['INC-0031', 'INC-0038']);
  });
  it('a decision is final, and only risk officers decide', () => {
    const a = ok(L.decideSuggestion(db, amaka, T, 'INC-0042', id('summary'), { decision: 'accept' }));
    err(L.decideSuggestion(a, amaka, T, 'INC-0042', id('summary'), { decision: 'accept' }), 'invalid_state');
    err(L.decideSuggestion(db, grace, T, 'INC-0042', id('summary'), { decision: 'accept' }), 'forbidden');
  });
});

describe('investigation and the first action', () => {
  const db = after('findings'); // findings recorded, no root cause yet
  it('only the assigned investigator records findings', () => {
    err(L.recordInvestigation(db, person('ngozi'), T, 'INC-0042', { findings: 'x' }), 'forbidden');
  });
  it('an action needs a recorded root cause first', () => {
    err(L.createAction(db, amaka, T, 'INC-0042', action0042), 'precondition');
  });
  it('the first action moves Under investigation → Remediation', () => {
    const a = ok(L.recordInvestigation(db, amaka, T, 'INC-0042', { rootCause: { text: 'Config change', state: 'Suspected' } }));
    const b = ok(L.createAction(a, amaka, T, 'INC-0042', action0042));
    expect(b.incidents['INC-0042'].status).toBe('Remediation');
    expect(b.actions['ACT-0042-1']).toMatchObject({ status: 'Not started', ownerId: 'david', department: 'IT' });
    expect(last(b)).toMatchObject({ type: 'action.created', from: 'Under investigation', to: 'Remediation' });
    const c = ok(L.createAction(b, amaka, T, 'INC-0042', { ...action0042, title: 'Second' }));
    expect(c.incidents['INC-0042'].status).toBe('Remediation');
    expect(c.actions['ACT-0042-2']).toBeDefined();
  });
  it('rejects a past due date, a missing owner and self-review', () => {
    const a = ok(L.recordInvestigation(db, amaka, T, 'INC-0042', { rootCause: { text: 'Config change', state: 'Suspected' } }));
    err(L.createAction(a, amaka, T, 'INC-0042', { ...action0042, dueDate: '2026-12-01' }), 'precondition');
    err(L.createAction(a, amaka, T, 'INC-0042', { ...action0042, ownerId: '' }), 'precondition');
    err(L.createAction(a, amaka, T, 'INC-0042', { ...action0042, reviewerId: 'david' }), 'precondition');
    err(L.createAction(a, david, T, 'INC-0042', action0042), 'forbidden');
  });
  it('Suspected → Confirmed needs a reason', () => {
    const a = ok(L.recordInvestigation(db, amaka, T, 'INC-0042', { rootCause: { text: 'Config change', state: 'Suspected' } }));
    err(L.recordInvestigation(a, amaka, T, 'INC-0042', { rootCause: { text: 'Config change', state: 'Confirmed' } }), 'precondition');
    expect(last(ok(L.recordInvestigation(a, amaka, T, 'INC-0042', { rootCause: { text: 'Config change', state: 'Confirmed', reason: 'Tested' } }))).type).toBe('root_cause.confirmed');
  });
});

describe('action lifecycle (IA §3.2, TC03, TC04)', () => {
  const created = after('action');
  const A = 'ACT-0042-1';
  it('Not started → In progress on the first progress note (owner only)', () => {
    expect(ok(L.updateProgress(created, david, T, A, 'Started')).actions[A].status).toBe('In progress');
    err(L.updateProgress(created, amaka, T, A, 'x'), 'forbidden');
    err(L.updateProgress(created, david, T, A, ' '), 'precondition');
  });
  it('In progress → Evidence submitted (v1), at least one file', () => {
    const p = after('progress');
    err(L.submitEvidence(p, david, T, A, { files: [], note: '' }), 'precondition');
    const a = ok(L.submitEvidence(p, david, T, A, { files: [{ name: 'a.png', size: 1 }], note: '' }));
    expect(a.actions[A]).toMatchObject({ status: 'Evidence submitted' });
    expect(a.actions[A].evidence[0].v).toBe(1);
  });
  const submitted = after('v1');
  it('Return needs a reason and pins it to the version', () => {
    err(L.returnEvidence(submitted, amaka, T, A, ''), 'precondition');
    const a = ok(L.returnEvidence(submitted, amaka, T, A, 'Attach test results'));
    expect(a.actions[A].status).toBe('Changes requested');
    expect(a.actions[A].evidence[0].decision).toMatchObject({ type: 'returned', reason: 'Attach test results' });
  });
  it('Changes requested → resubmit as v2', () => {
    const a = after('v2');
    expect(a.actions[A].status).toBe('Evidence submitted');
    expect(a.actions[A].evidence.map((v) => v.v)).toEqual([1, 2]);
  });
  it('the owner can never approve or return their own evidence (D-018)', () => {
    err(L.approveAction(submitted, david, T, A), 'forbidden');
    err(L.returnEvidence(submitted, david, T, A, 'x'), 'forbidden');
  });
  it('approve only when evidence is waiting', () => {
    err(L.approveAction(created, amaka, T, A), 'invalid_state');
  });
  it('approving the last open action moves the incident to Pending closure (system event)', () => {
    const a = after('approve');
    expect(a.actions[A].status).toBe('Approved');
    expect(a.incidents['INC-0042'].status).toBe('Pending closure');
    expect(last(a)).toMatchObject({ type: 'incident.ready_for_closure', actorId: 'system' });
  });
  it('approving one of two open actions leaves the incident in Remediation', () => {
    const two = ok(L.createAction(after('v2'), amaka, T, 'INC-0042', { ...action0042, title: 'Second', dueDate: '2026-12-20' }));
    const a = ok(L.approveAction(two, amaka, T, A));
    expect(a.incidents['INC-0042'].status).toBe('Remediation');
  });
  it('Reject (any open state) needs a reason; Rejected and Approved are final', () => {
    err(L.rejectAction(created, amaka, T, A, ''), 'precondition');
    const a = ok(L.rejectAction(created, amaka, T, A, 'Replaced by a vendor fix'));
    expect(a.actions[A].status).toBe('Rejected');
    err(L.rejectAction(a, amaka, T, A, 'again'), 'invalid_state');
    err(L.updateProgress(a, david, T, A, 'x'), 'invalid_state');
  });
});

describe('closure, reopen and escalation (TC05, TC08)', () => {
  const pending = after('approve');
  const c = { comment: 'Done', reporterNote: 'Fixed, thank you', confirmRootCause: { reason: 'Tests passed' } };
  it('Pending closure → Closed · Resolved, comment and reporter note required', () => {
    err(L.closeIncident(pending, amaka, T, 'INC-0042', { ...c, comment: '' }), 'precondition');
    err(L.closeIncident(pending, amaka, T, 'INC-0042', { ...c, reporterNote: '' }), 'precondition');
    const a = ok(L.closeIncident(pending, amaka, T, 'INC-0042', c));
    expect(a.incidents['INC-0042']).toMatchObject({ status: 'Closed', outcome: 'Resolved' });
  });
  it('a Suspected cause is confirmed (with a reason) or left unconfirmed with a reason', () => {
    const { confirmRootCause: _c, ...bare } = c;
    err(L.closeIncident(pending, amaka, T, 'INC-0042', bare), 'precondition');
    const u = ok(L.closeIncident(pending, amaka, T, 'INC-0042', { ...bare, unconfirmedReason: 'Vendor log not yet received' }));
    expect(u.incidents['INC-0042'].investigation.rootCause?.state).toBe('Suspected');
    expect(u.incidents['INC-0042'].closure?.unconfirmedReason).toBe('Vendor log not yet received');
    const k = ok(L.closeIncident(pending, amaka, T, 'INC-0042', c));
    expect(k.incidents['INC-0042'].investigation.rootCause?.state).toBe('Confirmed');
  });
  it('closing from Remediation is refused while actions are open', () => {
    err(L.closeIncident(after('action'), amaka, T, 'INC-0042', c), 'invalid_state');
  });
  it('only risk officers close', () => {
    err(L.closeIncident(pending, grace, T, 'INC-0042', c), 'forbidden');
  });
  it('Reopen from Pending closure or Closed → Remediation, reason required', () => {
    err(L.reopenIncident(pending, amaka, T, 'INC-0042', ''), 'precondition');
    expect(ok(L.reopenIncident(pending, amaka, T, 'INC-0042', 'Failures returned')).incidents['INC-0042'].status).toBe('Remediation');
    const closed = after('close');
    const r = ok(L.reopenIncident(closed, amaka, T, 'INC-0042', 'Failures returned'));
    expect(r.incidents['INC-0042']).toMatchObject({ status: 'Remediation', outcome: undefined });
    err(L.reopenIncident(after('action'), amaka, T, 'INC-0042', 'x'), 'invalid_state');
  });
  const before = after('triage');
  const e = { to: 'Executive management', recipients: ['samuel'], reason: 'Exposure', urgency: 'Urgent' as const };
  it('Escalate adds the flag and keeps the stage', () => {
    const a = ok(L.escalate(before, amaka, T, 'INC-0036', e));
    expect(a.incidents['INC-0036']).toMatchObject({ status: 'Remediation', escalation: { urgency: 'Urgent', by: 'amaka' } });
    expect(last(a)).toMatchObject({ type: 'incident.escalated', from: 'Remediation', to: 'Remediation' });
    err(L.escalate(a, amaka, T, 'INC-0036', e), 'invalid_state');
  });
  it('escalation needs a destination and reason; heads only in their department; never when closed', () => {
    err(L.escalate(before, amaka, T, 'INC-0036', { ...e, reason: '' }), 'precondition');
    err(L.escalate(before, amaka, T, 'INC-0036', { ...e, recipients: [] }), 'precondition');
    err(L.escalate(before, grace, T, 'INC-0036', e), 'forbidden');
    err(L.escalate(before, amaka, T, 'INC-0037', e), 'invalid_state');
    err(L.escalate(before, samuel, T, 'INC-0036', e), 'forbidden');
  });
  it('only a recipient acknowledges', () => {
    const a = ok(L.escalate(before, amaka, T, 'INC-0036', e));
    expect(ok(L.acknowledgeEscalation(a, samuel, T, 'INC-0036')).incidents['INC-0036'].escalation?.acknowledgedAt).toBe(T);
    err(L.acknowledgeEscalation(a, grace, T, 'INC-0036'), 'forbidden');
  });
  it('acknowledging records the comment and an audit entry, once', () => {
    const a = ok(L.acknowledgeEscalation(ok(L.escalate(before, amaka, T, 'INC-0036', e)), samuel, T, 'INC-0036', 'Approve card replacement; I will call the regulator.'));
    expect(a.incidents['INC-0036'].escalation).toMatchObject({ acknowledgedBy: 'samuel', ackComment: 'Approve card replacement; I will call the regulator.' });
    expect(last(a)).toMatchObject({ type: 'incident.escalation_acknowledged', ref: 'INC-0036', reason: 'Approve card replacement; I will call the regulator.' });
    err(L.acknowledgeEscalation(a, samuel, T, 'INC-0036'), 'invalid_state');
  });
});

describe('monitoring', () => {
  const db = after('action');
  const r = { department: 'IT' as const, headId: 'kunle', actionIds: ['ACT-0021-2'], message: 'Please update by Friday', replyBy: '2026-12-05' };
  it('request update: analytics roles only, one open request per department', () => {
    const a = ok(L.requestUpdate(db, samuel, T, r));
    expect(a.updateRequests).toHaveLength(1);
    err(L.requestUpdate(a, samuel, T, r), 'invalid_state');
    err(L.requestUpdate(db, david, T, r), 'forbidden');
    err(L.requestUpdate(db, samuel, T, { ...r, message: '' }), 'precondition');
  });
  it('request update: recorded on each action; a head answers rather than asks; reply-by after today', () => {
    const two = { ...r, actionIds: ['ACT-0021-2', 'ACT-0042-1'] };
    const a = ok(L.requestUpdate(db, samuel, T, two));
    expect(a.audit.slice(-2).map((x) => [x.type, x.actionId])).toEqual([
      ['update.requested', 'ACT-0021-2'],
      ['update.requested', 'ACT-0042-1'],
    ]);
    err(L.requestUpdate(db, grace, T, r), 'forbidden');
    err(L.requestUpdate(db, samuel, T, { ...r, replyBy: '2026-12-02' }), 'precondition');
  });
  it('a denied access attempt is recorded without any record detail', () => {
    expect(last(ok(L.recordDenied(db, chidi, T, 'INC-0036')))).toMatchObject({ type: 'access.denied', actorId: 'chidi', ref: 'INC-0036' });
  });
});

describe('AI recurrence link (TC07)', () => {
  it('links both ways and names the incidents in the audit entry', () => {
    const db = after('triage');
    const sug = db.incidents['INC-0042'].ai.find((x) => x.field === 'recurrence')!;
    const r = L.decideSuggestion(db, person('amaka'), '2026-12-02T11:00', 'INC-0042', sug.id, { decision: 'accept' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.db.incidents['INC-0042'].related).toEqual(['INC-0031', 'INC-0038']);
    expect(r.db.incidents['INC-0031'].related).toContain('INC-0042');
    expect(r.db.incidents['INC-0038'].related).toContain('INC-0042');
    expect(r.events[0].summary).toBe('AI recurrence suggestion accepted: linked INC-0031 and INC-0038 as related');
  });
});

describe('evidence decisions record the criteria (TC04)', () => {
  it('approve keeps the comment and refuses when a criterion is Not met', () => {
    const db = after('v2');
    const amaka = person('amaka');
    err(L.approveAction(db, amaka, '2026-12-08T14:10', 'ACT-0042-1', { criteria: [true, false, true] }), 'precondition');
    const r = ok(L.approveAction(db, amaka, '2026-12-08T14:10', 'ACT-0042-1', { comment: 'Looks right', criteria: [true, true, true] }));
    expect(r.actions['ACT-0042-1'].evidence[1].decision).toMatchObject({ type: 'approved', reason: 'Looks right', criteria: [true, true, true] });
  });
  it('investigation files are added by the investigator only', () => {
    const db = after('triage');
    err(L.addInvestigationFile(db, person('david'), '2026-12-02T15:00', 'INC-0042', [{ name: 'x.pdf', size: 1 }]), 'forbidden');
    const r = ok(L.addInvestigationFile(db, person('amaka'), '2026-12-02T15:00', 'INC-0042', [{ name: 'x.pdf', size: 1 }]));
    expect(r.incidents['INC-0042'].investigation.files[0]).toMatchObject({ name: 'x.pdf', addedBy: 'amaka' });
  });
});

describe('owner control between hand-overs (D-187)', () => {
  const created = after('action'); // ACT-0042-1: owner David, reviewer Amaka, due 9 Dec
  const A = 'ACT-0042-1';
  it('Start work: Not started → In progress, owner only, once', () => {
    const a = ok(L.startWork(created, david, T, A, 'Restoring the config today'));
    expect(a.actions[A].status).toBe('In progress');
    expect(last(a)).toMatchObject({ type: 'action.started', from: 'Not started', to: 'In progress' });
    err(L.startWork(created, amaka, T, A), 'forbidden');
    err(L.startWork(a, david, T, A), 'invalid_state');
  });
  it('Blocked needs a reason and what is needed; status is unchanged', () => {
    err(L.setWorkState(created, david, T, A, { state: 'Blocked', reason: 'Vendor', needs: '' }), 'precondition');
    err(L.setWorkState(created, david, T, A, { state: 'At risk', reason: ' ' }), 'precondition');
    err(L.setWorkState(created, amaka, T, A, { state: 'Blocked', reason: 'x', needs: 'y' }), 'forbidden');
    const a = ok(L.setWorkState(created, david, T, A, { state: 'Blocked', reason: 'No vendor access', needs: 'Access from IT Security' }));
    expect(a.actions[A]).toMatchObject({ status: 'Not started', workState: { state: 'Blocked', needs: 'Access from IT Security', by: 'david' } });
    expect(last(a)).toMatchObject({ type: 'action.work_state_changed', from: 'On track', to: 'Blocked' });
    expect(a.actions[A].notes.at(-1)).toMatchObject({ kind: 'state' });
    const b = ok(L.setWorkState(a, david, T, A, { state: 'On track', reason: 'Access granted' }));
    expect(b.actions[A].workState).toBeUndefined();
  });
  it('submitting evidence clears the working state', () => {
    const p = ok(L.setWorkState(after('progress'), david, T, A, { state: 'At risk', reason: 'Tests slow' }));
    const a = ok(L.submitEvidence(p, david, T, A, { files: [{ name: 'a.png', size: 1 }], note: '' }));
    expect(a.actions[A].workState).toBeUndefined();
    err(L.setWorkState(a, david, T, A, { state: 'Blocked', reason: 'x', needs: 'y' }), 'invalid_state');
  });
  it('more time: a later date and a reason; one open request; the reviewer decides', () => {
    err(L.requestMoreTime(created, david, T, A, { proposedDue: '2026-12-08', reason: 'x' }), 'precondition');
    err(L.requestMoreTime(created, david, T, A, { proposedDue: '2026-12-12', reason: '' }), 'precondition');
    const a = ok(L.requestMoreTime(created, david, T, A, { proposedDue: '2026-12-12', reason: 'Vendor slot is on the 11th' }));
    expect(a.actions[A].dueDate).toBe('2026-12-09');
    err(L.requestMoreTime(a, david, T, A, { proposedDue: '2026-12-15', reason: 'again' }), 'precondition');
    err(L.decideMoreTime(a, david, T, A, { approve: true }), 'forbidden');
    err(L.decideMoreTime(a, amaka, T, A, { approve: false }), 'precondition');
    const yes = ok(L.decideMoreTime(a, amaka, T, A, { approve: true }));
    expect(yes.actions[A]).toMatchObject({ dueDate: '2026-12-12', originalDueDate: '2026-12-09' });
    expect(last(yes)).toMatchObject({ type: 'action.more_time_decided', from: '2026-12-09', to: '2026-12-12' });
    const no = ok(L.decideMoreTime(a, amaka, T, A, { approve: false, comment: 'Use the spare reader' }));
    expect(no.actions[A].dueDate).toBe('2026-12-09');
    expect(no.actions[A].timeRequest?.decision).toMatchObject({ approved: false, comment: 'Use the spare reader' });
    err(L.decideMoreTime(yes, amaka, T, A, { approve: true }), 'invalid_state');
  });
});
