// The reporter's four stages match the My Reports status frames, and never reveal investigation content (D-019).
import { describe, expect, it } from 'vitest';
import { after } from '../../data/scenarios';
import { stageOf, stageTimeline, updatesFor } from './reporter';

describe('reporter stages (My Reports status)', () => {
  it('Under investigation: two done, current stage with its time, Resolved not yet', () => {
    const db = after('draft');
    expect(stageTimeline(db.incidents['INC-0042'], db)).toEqual([
      { stage: 'Reported', at: '2026-12-02T10:42', state: 'done' },
      { stage: 'Under review', at: '2026-12-02T10:50', state: 'done' },
      { stage: 'Under investigation', at: '2026-12-02T10:58', state: 'current' },
      { stage: 'Resolved', at: undefined, state: 'todo' },
    ]);
  });
  it('Resolved: all four done, resolved 10 Dec 15:30', () => {
    const db = after('close');
    const steps = stageTimeline(db.incidents['INC-0042'], db);
    expect(steps.every((s) => s.state === 'done')).toBe(true);
    expect(steps[3]).toMatchObject({ stage: 'Resolved', at: '2026-12-10T15:30' });
    expect(updatesFor(db.incidents['INC-0042'], db).map((u) => u.stage)).toEqual(['Resolved', 'Under investigation', 'Under review', 'Reported']);
  });
  it('just reported: Reported is done straight away', () => {
    const db = after('report');
    expect(stageTimeline(db.incidents['INC-0042'], db).map((s) => s.state)).toEqual(['done', 'todo', 'todo', 'todo']);
  });
  it('maps every internal status to one of the reporter’s stages', () => {
    const db = after('close');
    const stages = new Set(Object.values(db.incidents).map(stageOf));
    expect([...stages].every((s) => ['Reported', 'Under review', 'Under investigation', 'Resolved', 'Closed'].includes(s))).toBe(true);
  });
});
