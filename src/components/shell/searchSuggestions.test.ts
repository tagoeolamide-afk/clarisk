// Top-search suggestions (D-186): only records the person may open, best matches first.
import { describe, expect, it } from 'vitest';
import { after } from '../../data/scenarios';
import { person } from '../../domain/people';
import { highlight, suggest } from './searchSuggestions';

const db = after('action');

describe('top search suggestions', () => {
  it('waits for two characters', () => {
    expect(suggest(db, person('amaka'), 'I')).toEqual([]);
  });
  it('puts a matching reference first, in full or in part', () => {
    const s = suggest(db, person('amaka'), '0042');
    expect(s[0]).toMatchObject({ group: 'Incidents', ref: 'INC-0042', to: '/incidents/INC-0042' });
    expect(s.some((x) => x.group === 'Actions' && x.ref === 'ACT-0042-1')).toBe(true);
  });
  it('matches the start of words in titles', () => {
    const s = suggest(db, person('amaka'), 'skim');
    expect(s.map((x) => x.ref)).toContain('INC-0039');
  });
  it('never suggests a record the person cannot open', () => {
    const david = suggest(db, person('david'), 'INC');
    expect(david.every((x) => x.group === 'Actions')).toBe(true);
    const chidi = suggest(db, person('chidi'), 'payment');
    expect(chidi.every((x) => x.group === 'Your reports' && x.to.startsWith('/my-reports/'))).toBe(true);
    expect(suggest(db, person('samuel'), 'ACT-').filter((x) => x.group === 'Actions')).toEqual([]);
  });
  it('caps each group at four', () => {
    const s = suggest(db, person('amaka'), 'in');
    for (const g of ['Incidents', 'Actions']) expect(s.filter((x) => x.group === g).length).toBeLessThanOrEqual(4);
  });
  it('finds people for the administrator', () => {
    expect(suggest(db, person('kemi'), 'ngozi')[0]).toMatchObject({ group: 'People', ref: 'Ngozi Uche' });
  });
  it('marks the typed part', () => {
    expect(highlight('Card skimming device', 'SKIM')).toEqual(['Card ', 'skim', 'ming device']);
  });
});
