import { inPeriod, monthlyTotals, periodRange } from './analytics';
import { addMonths } from './months';
import { SOURCE, TYPE } from '../constants';

const TODAY = '2026-12-27';

describe('periodRange', () => {
  test.each([
    ['month', '2026-12-01', '2026-12-31'],
    ['quarter', '2026-10-01', '2026-12-31'],
    ['half', '2026-07-01', '2026-12-31'],
    ['year', '2026-01-01', '2026-12-31'],
    ['all', '', ''],
  ])('%s goes to the end of this month, where its card charges are dated', (period, from, to) => {
    expect(periodRange(period, TODAY)).toEqual({ from, to });
  });
  test('crosses the year', () => {
    expect(periodRange('half', '2026-02-10')).toEqual({ from: '2025-09-01', to: '2026-02-28' });
  });
});

describe('inPeriod', () => {
  const list = [{ date: '2026-11-30' }, { date: '2026-12-01T10:00:00Z' }, { date: '2026-12-31' }, { date: 'x' }];
  test('goes by the date a transaction counts in, both ends included', () => {
    expect(inPeriod(list, { from: '2026-12-01', to: '2026-12-31' })).toEqual([list[1], list[2]]);
    expect(inPeriod(list, { from: '', to: '2026-11-30' })).toEqual([list[0]]);
  });
  test('without a range everything is in it, also what has no usable date', () => {
    expect(inPeriod(list, { from: '', to: '' })).toEqual(list);
  });
});

describe('monthlyTotals', () => {
  const tx = (type, date, shekels, extra) => ({ type, date, category: 'x', amountAgorot: shekels * 100, ...extra });
  const onCard = (month, shekels, type = TYPE.EXPENSE) => tx(type, `${month}-28`, shekels, { source: SOURCE.MAX, chargeDate: `${addMonths(month, 1)}-10` });

  test('income and spending of every month that has transactions, newest first', () => {
    const list = [tx(TYPE.EXPENSE, '2026-09-02', 10), tx(TYPE.INCOME, '2026-09-03', 50), tx(TYPE.EXPENSE, '2026-11-30', 7)];
    expect(monthlyTotals(list, list, TODAY)).toEqual([
      { month: '2026-11', income: 0, spent: 700, partial: false },
      { month: '2026-09', income: 5000, spent: 1000, partial: false },
    ]);
  });

  test('refunds lower the spending; a month that lacks a statement is partial, judged by all the transactions', () => {
    const all = [onCard('2026-11', 100), onCard('2026-11', 30, TYPE.INCOME), tx(TYPE.EXPENSE, '2026-12-05', 5)];
    expect(monthlyTotals(all, all, TODAY)).toEqual([
      { month: '2026-12', income: 0, spent: 500, partial: true },
      { month: '2026-11', income: 0, spent: 7000, partial: false },
    ]);
    // Only December is in the period: that a statement is missing is known from November.
    expect(monthlyTotals([all[2]], all, TODAY)).toEqual([{ month: '2026-12', income: 0, spent: 500, partial: true }]);
  });

  test('nothing in, nothing out', () => {
    expect(monthlyTotals([], [], TODAY)).toEqual([]);
    expect(monthlyTotals([{ type: TYPE.EXPENSE, date: 'x', amountAgorot: 5 }], [], TODAY)).toEqual([]);
  });
});
