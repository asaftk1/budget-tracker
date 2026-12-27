import { importedStatements, statementMonth } from './statements';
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
