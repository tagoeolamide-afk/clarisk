import { describe, expect, it } from 'vitest';
import { after } from '../../data/scenarios';
import { dueText, groupActions, tabs } from './actions';

describe('T05 action helpers', () => {
  it('words the due date from the clock', () => {
    const a = after('action').actions['ACT-0042-1'];
    expect(dueText(a, '2026-12-05T10:00')).toEqual({ text: 'On time · due in 4 days', tone: 'ok' });
    expect(dueText(a, '2026-12-08T10:00')).toEqual({ text: 'On time · due tomorrow', tone: 'ok' });
    expect(dueText(a, '2026-12-11T10:00')).toEqual({ text: 'Overdue · 2 days', tone: 'overdue' });
    const done = after('approve').actions['ACT-0042-1'];
    expect(dueText(done, '2026-12-10T10:00')).toEqual({ text: 'Completed 8 Dec · on time', tone: 'done' });
  });
  it('groups open actions by urgency and keeps completed ones apart', () => {
    const db = after('action');
    const now = '2026-12-02T17:00';
    const groups = groupActions(Object.values(db.actions), now);
    expect(groups.map((g) => g.key)).toEqual(['overdue', 'week', 'later', 'done']);
    const overdue = groups[0].items;
    expect(overdue.every((a, k) => k === 0 || a.dueDate >= overdue[k - 1].dueDate)).toBe(true);
    expect(groups.find((g) => g.key === 'week')!.items.map((a) => a.id)).toContain('ACT-0042-1');
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    expect(total).toBe(Object.keys(db.actions).length);
  });
  it('tab filters match the status rules', () => {
    const db = after('v1');
    const a = db.actions['ACT-0042-1'];
    expect(tabs.find((t) => t.value === 'review')!.test(a, '2026-12-05T15:50')).toBe(true);
    expect(tabs.find((t) => t.value === 'approved')!.test(a, '2026-12-05T15:50')).toBe(false);
  });
});
