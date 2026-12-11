// T01 / T02 figures as the screens calculate them, for the people who see them (TC06).
import { describe, expect, it } from 'vitest';
import { after, asOf, journeyDb } from '../../data/scenarios';
import { person } from '../../domain/people';
import { departmentRows, groups, overdueWeekAgo, readScope, scoped, workingDaysFrom } from './metrics';

const scope = (q: string) => readScope(new URLSearchParams(q));
const samuel = person('samuel');

describe('dashboard figures', () => {
  it('J6 · High + Branch 04 on 5 Dec: 5 incidents, 3 open actions, 1 overdue (ACT-0021-2)', () => {
    const sc = scoped(journeyDb('J6'), samuel, scope('severity=High&branch=Branch+04'), '2026-12-05T10:00');
    expect(sc.incidents.map((i) => i.ref).sort()).toEqual(['INC-0017', 'INC-0021', 'INC-0025', 'INC-0035', 'INC-0042']);
    expect(groups(sc.incidents)).toEqual({ Open: 0, 'Under investigation': 3, Closed: 2 });
    expect(sc.open).toHaveLength(3);
    expect(sc.overdue.map((a) => a.id)).toEqual(['ACT-0021-2']);
  });
  it('9 Dec, all incidents: 153 total and 18 overdue actions, Operations first with 5', () => {
    const now = '2026-12-09T17:15';
    const sc = scoped(asOf(after('approve'), now), samuel, scope(''), now);
    expect(sc.incidents).toHaveLength(153);
    expect(sc.overdue).toHaveLength(18);
    const rows = departmentRows(sc, now);
    expect(rows.slice(0, 4).map((r) => [r.department, r.overdue.length])).toEqual([
      ['Operations', 5],
      ['IT', 4],
      ['Cards & payments', 3],
      ['Finance', 2],
    ]);
    expect(overdueWeekAgo(sc.actions, now)).toBeLessThan(18);
  });
  it('a head of department only ever counts their own department', () => {
    const sc = scoped(after('approve'), person('grace'), scope(''), '2026-12-09T17:15');
    expect(new Set(sc.incidents.map((i) => i.department))).toEqual(new Set(['Operations']));
  });
  it('reply-by is 3 working days, skipping the weekend', () => {
    expect(workingDaysFrom('2026-12-09T17:15', 3)).toBe('2026-12-14'); // Wed → Mon
    expect(workingDaysFrom('2026-12-07T09:00', 3)).toBe('2026-12-10'); // Mon → Thu
  });
});
