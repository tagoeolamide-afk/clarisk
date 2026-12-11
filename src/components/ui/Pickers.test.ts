// What people type into the Date and Time pickers (D-164).
import { describe, expect, it } from 'vitest';
import { displayDate, parseDate, parseTime } from './Pickers';

describe('parseDate', () => {
  it('reads the common ways of writing a date, day first', () => {
    for (const t of ['2 Dec 2026', '2 December 2026', '02/12/2026', '2.12.2026', '2026-12-02', ' 2 dec. 2026 ']) expect(parseDate(t)).toBe('2026-12-02');
  });
  it('refuses dates that do not exist or cannot be read', () => {
    for (const t of ['31/11/2026', '30 Feb 2026', 'banana', '12/2026', '2 Dek 2026']) expect(parseDate(t)).toBeNull();
  });
  it('treats an empty box as no date', () => expect(parseDate('  ')).toBe(''));
  it('shows dates as "2 Dec 2026"', () => expect(displayDate('2026-12-02')).toBe('2 Dec 2026'));
});

describe('parseTime', () => {
  it('reads 24-hour times', () => {
    expect(parseTime('10:15')).toBe('10:15');
    expect(parseTime('10.15')).toBe('10:15');
    expect(parseTime('1015')).toBe('10:15');
    expect(parseTime('9:05')).toBe('09:05');
    expect(parseTime('9')).toBe('09:00');
  });
  it('refuses impossible times', () => {
    for (const t of ['25:00', '10:60', 'noon', '1:2:3']) expect(parseTime(t)).toBeNull();
  });
});
