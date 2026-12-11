// P7: My tasks grouping, the reports calculations, and the reply, pattern, insight and configuration commands.
import { describe, expect, it } from 'vitest';
import * as L from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { journeyDb } from '../../data/scenarios';
import { buildTasks, nextStep, openTaskCount } from './tasks';
import { breakdown, changeText, monthsOf, monthLabel } from '../reports/reports';
import type { Db, Result } from '../../domain/types';

const ok = (r: Result): Db => {
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`);
  return r.db;
};
const code = (r: Result) => (r.ok ? 'ok' : r.code);
const [amaka, david, grace, samuel, kemi, lawal] = ['amaka', 'david', 'grace', 'samuel', 'kemi', 'lawal'].map(person);

describe('My tasks (T07)', () => {
  it('J9: the returned action leads, then overdue; waiting and later are apart', () => {
    const groups = buildTasks(journeyDb('J9'), david, '2026-12-05T16:10');
    const g = Object.fromEntries(groups.map((x) => [x.key, x.items.map((t) => t.id)]));
    expect(g.attention).toEqual(['ACT-0042-1', 'ACT-L105-3']);
    expect(g.waiting).toEqual(['ACT-L099-3']);
    expect(g.later).toEqual(['ACT-L093-3']);
    expect(openTaskCount(groups)).toBe(3);
  });
  it('the button names the next step', () => {
    const a = journeyDb('J9').actions['ACT-0042-1'];
    expect(nextStep(a)).toBe('Submit version 2');
  });
  it('J10: an unanswered update request is first; replying moves it to Done', () => {
    const db = journeyDb('J10');
    const now = '2026-12-10T09:00';
    expect(buildTasks(db, grace, now)[0].items[0]).toMatchObject({ kind: 'update', id: 'UR-1' });
    const next = ok(L.replyToUpdateRequest(db, grace, now, 'UR-1', { text: 'On track.', reasons: ['Staff capacity'], recoveryDate: '2026-12-18' }));
    const groups = buildTasks(next, grace, now);
    expect(groups.find((x) => x.key === 'attention')).toBeUndefined();
    expect(groups.find((x) => x.key === 'done')!.items[0].id).toBe('UR-1');
  });
});

describe('update reply', () => {
  const db = journeyDb('J10');
  const now = '2026-12-10T09:00';
  const reply = { text: 'On track.', reasons: ['Staff capacity'], recoveryDate: '2026-12-18' };
  it('only the head replies, once, with status, reason and date', () => {
    expect(code(L.replyToUpdateRequest(db, samuel, now, 'UR-1', reply))).toBe('forbidden');
    expect(code(L.replyToUpdateRequest(db, grace, now, 'UR-1', { ...reply, reasons: [] }))).toBe('precondition');
    const next = ok(L.replyToUpdateRequest(db, grace, now, 'UR-1', reply));
    expect(next.audit.filter((e) => e.type === 'update.provided')).toHaveLength(5);
    expect(code(L.replyToUpdateRequest(next, grace, now, 'UR-1', reply))).toBe('invalid_state');
  });
});

describe('reports (T08)', () => {
  const now = '2026-12-10T16:00';
  it('periods are whole months ending with the current one', () => {
    expect(monthsOf('Last 3 months', now)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(monthsOf('Last 3 months', now, 1)).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(monthLabel('2026-12', now)).toBe('Dec (to 10th)');
  });
  it('change is stated in words', () => {
    expect(changeText({ qPrev: 19, qNow: 33 })).toBe('+14 · 19 → 33');
    expect(changeText({ qPrev: 9, qNow: 6 })).toBe('−3 · 9 → 6');
    expect(changeText({ qPrev: 4, qNow: 4 })).toBe('No change · 4 → 4');
  });
  it('breakdown shares add up and rows are largest first', () => {
    const list = Object.values(journeyDb('J11').incidents).filter((i) => i.reportedAt >= '2026-07');
    const rows = breakdown(list, list, 'category', now);
    expect(rows.reduce((n, r) => n + r.incidents, 0)).toBe(list.length);
    expect(rows.map((r) => r.incidents)).toEqual([...rows.map((r) => r.incidents)].sort((a, b) => b - a));
  });
});

describe('patterns, insights and annotations', () => {
  const db = journeyDb('J11');
  const now = '2026-12-10T16:00';
  it('a suggested pattern is confirmed by a reviewer; dismissing needs a reason', () => {
    expect(code(L.decidePattern(db, david, now, 'PT-3', 'confirm'))).toBe('forbidden');
    expect(code(L.decidePattern(db, amaka, now, 'PT-3', 'dismiss'))).toBe('precondition');
    const next = ok(L.decidePattern(db, amaka, now, 'PT-3', 'confirm'));
    expect(next.patterns.find((p) => p.id === 'PT-3')).toMatchObject({ state: 'confirmed', decidedBy: 'amaka' });
  });
  it('an insight is decided once', () => {
    const next = ok(L.decideInsight(db, amaka, now, 'x', 'confirm', 'Text'));
    expect(code(L.decideInsight(next, amaka, now, 'x', 'dismiss', 'Text', 'r'))).toBe('invalid_state');
  });
  it('annotations: risk officer only, not in the future', () => {
    expect(code(L.addAnnotation(db, samuel, now, { date: '2026-12-01', note: 'n' }))).toBe('forbidden');
    expect(code(L.addAnnotation(db, amaka, now, { date: '2026-12-11', note: 'n' }))).toBe('precondition');
    expect(ok(L.addAnnotation(db, amaka, now, { date: '2026-12-01', note: 'n' })).annotations).toHaveLength(2);
  });
});

describe('configuration changes (T10)', () => {
  const db = journeyDb('J12');
  const now = '2026-12-10T16:00';
  const perm = { kind: 'Permission' as const, key: 'perm:incident.close:deptHead', subject: 'Departmental head · Close incident', before: 'Not allowed', after: 'Own department', reason: 'Asked by heads.' };
  it('a sensitive change waits for a second administrator, never the requester', () => {
    expect(code(L.requestConfigChange(db, samuel, now, { ...perm, approverId: 'lawal' }))).toBe('forbidden');
    expect(code(L.requestConfigChange(db, kemi, now, { ...perm, reason: ' ' }))).toBe('precondition');
    expect(code(L.requestConfigChange(db, kemi, now, { ...perm, approverId: 'kemi' }))).toBe('precondition');
    const next = ok(L.requestConfigChange(db, kemi, now, { ...perm, approverId: 'lawal' }));
    const c = next.configChanges.at(-1)!;
    expect(c).toMatchObject({ status: 'Pending approval', approverId: 'lawal' });
    expect(Object.keys(c).sort()).toEqual(['after', 'approverId', 'at', 'before', 'by', 'id', 'key', 'kind', 'reason', 'status', 'subject']);
    expect(code(L.approveConfigChange(next, kemi, now, c.id))).toBe('forbidden');
    expect(ok(L.approveConfigChange(next, lawal, now, c.id)).configChanges.at(-1)!.status).toBe('Applied');
    expect(code(L.withdrawConfigChange(next, lawal, now, c.id))).toBe('forbidden');
    expect(ok(L.withdrawConfigChange(next, kemi, now, c.id)).configChanges.at(-1)!.status).toBe('Withdrawn');
  });
  it('an ordinary rule applies at once and keeps the number', () => {
    const next = ok(L.requestConfigChange(db, kemi, now, { kind: 'Rule', key: 'rule:triageWait', subject: 'Flag triage', before: '4 working hours', after: '6 working hours', reason: 'Mondays.' }));
    expect(next.config.rules.triageWait).toBe('6');
    expect(next.configChanges.at(-1)!.status).toBe('Applied');
  });
});
