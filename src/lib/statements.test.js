import { importedStatements, missingStatements, statementMonth } from './statements';
import { SOURCE } from '../constants';

const row = (source, chargeDate, extra) => ({ source, chargeDate, ...extra });

describe('statementMonth', () => {
  test('is the month before the charge, also after the user moved the transaction to another month', () => {
    expect(statementMonth(row(SOURCE.MAX, '2026-12-10', { date: '2026-11-30' }))).toBe('2026-11');
    expect(statementMonth(row(SOURCE.MAX, '2027-01-10', { date: '2026-08-31' }))).toBe('2026-12');
  });
  test('without a charge date it is the month of the transaction; manual entries belong to no statement', () => {
    expect(statementMonth({ source: SOURCE.MAX, date: '2026-11-30' })).toBe('2026-11');
    expect(statementMonth({ date: '2026-11-30' })).toBeNull();
  });
});

describe('importedStatements', () => {
  test('lists the months of each card, oldest first, and the last one that was already charged', () => {
    const list = [
      row(SOURCE.MAX, '2027-01-10'), row(SOURCE.MAX, '2026-12-10'), row(SOURCE.MAX, '2026-12-10'),
      row(SOURCE.ISRACARD, '2026-10-02'), row(SOURCE.ISRACARD, '2026-12-02'), { date: '2026-12-05' },
    ];
    expect(importedStatements(list, '2026-12-27')).toEqual({
      [SOURCE.MAX]: { months: ['2026-11', '2026-12'], lastClosed: '2026-11' },
      [SOURCE.ISRACARD]: { months: ['2026-09', '2026-11'], lastClosed: '2026-11' },
    });
  });
  test('a card with only an open statement has no closed one', () => {
    expect(importedStatements([row(SOURCE.MAX, '2027-01-10')], '2026-12-27')[SOURCE.MAX].lastClosed).toBeNull();
  });
});

describe('missingStatements', () => {
  const TODAY = '2026-12-27';
  const isracard = ['2026-10-02', '2026-11-02', '2026-12-02'].map((charged) => row(SOURCE.ISRACARD, charged)); // Sep to Nov
  const max = ['2026-12-10', '2027-01-10'].map((charged) => row(SOURCE.MAX, charged)); // Nov, and an open December
  const missing = (list, month) => missingStatements(list, month, TODAY);

  test('this month: one card was not imported yet, and the file of the other is from before its charge date', () => {
    expect(missing([...isracard, ...max], '2026-12')).toEqual([
      { source: SOURCE.ISRACARD, open: false },
      { source: SOURCE.MAX, open: true },
    ]);
  });

  test('a month with a charged statement of every card lacks nothing', () => {
    expect(missing([...isracard, ...max], '2026-11')).toEqual([]);
  });

  test('a month that was skipped between two statements is missing one', () => {
    expect(missing([isracard[0], isracard[2]], '2026-10')).toEqual([{ source: SOURCE.ISRACARD, open: false }]);
  });

  test('nothing is expected before the first statement of a card, or after half a year without one', () => {
    expect(missing(isracard, '2026-08')).toEqual([]);
    const old = [row(SOURCE.MAX, '2026-06-10')]; // May
    expect(missing(old, '2026-11')).toEqual([{ source: SOURCE.MAX, open: false }]);
    expect(missing(old, '2026-12')).toEqual([]);
  });

  test('without imports, or in a month that has not started, there is nothing to wait for', () => {
    expect(missing([{ date: '2026-12-01' }], '2026-12')).toEqual([]);
    expect(missing(isracard, '2027-01')).toEqual([]);
  });
});
