import { monthOverview, spendingByMonth } from './monthOverview';
import { addMonths } from './months';
import { SOURCE, TYPE } from '../constants';

const TODAY = '2026-12-27';
const spend = (month, shekels, category = 'food') => ({ type: TYPE.EXPENSE, date: `${month}-05`, category, amountAgorot: shekels * 100 });
const earn = (month, shekels) => ({ type: TYPE.INCOME, date: `${month}-10`, category: 'pay', amountAgorot: shekels * 100 });
const onCard = (month, shekels, type = TYPE.EXPENSE, category = 'food') => ({
  type, source: SOURCE.MAX, category, amountAgorot: shekels * 100, date: `${month}-28`, chargeDate: `${addMonths(month, 1)}-10`,
});
const overview = (list, month = '2026-12') => monthOverview(list, month, TODAY);

describe('spent and left', () => {
  test('left is the income of the month minus its spending; other months do not count', () => {
    const result = overview([earn('2026-12', 1000), spend('2026-12', 300), spend('2026-11', 999), earn('2026-11', 5000)]);
    expect(result).toMatchObject({ income: 100000, spent: 30000, left: 70000 });
  });

  test('without income there is no "left" at all, not a zero and not a negative number', () => {
    expect(overview([spend('2026-12', 300)])).toMatchObject({ income: 0, spent: 30000, left: null });
  });

  test('a refund is not income: it lowers the spending, and a month that only has a refund still has no income', () => {
    const list = [spend('2026-11', 300), onCard('2026-11', 100, TYPE.INCOME)];
    expect(overview(list, '2026-11')).toMatchObject({ income: 0, spent: 20000, left: null });
  });

  test('spending more than the income gives a negative left, and refunds above the spending a negative spent', () => {
    expect(overview([earn('2026-12', 100), spend('2026-12', 300)]).left).toBe(-20000);
    expect(overview([onCard('2026-11', 100, TYPE.INCOME)], '2026-11').spent).toBe(-10000);
  });

  test('categories come ranked, the ones in credit apart', () => {
    const { categories } = overview([spend('2026-12', 10, 'a'), spend('2026-12', 30, 'b'), onCard('2026-12', 5, TYPE.INCOME, 'c')]);
    expect(categories).toEqual({ spent: [{ name: 'b', value: 3000 }, { name: 'a', value: 1000 }], credited: [{ name: 'c', value: 500 }] });
  });
});

describe('what the numbers still lack', () => {
  test('a missing or open statement is reported with the month', () => {
    expect(overview([onCard('2026-11', 50), spend('2026-12', 10)]).missing).toEqual([{ source: SOURCE.MAX, open: false }]);
    expect(overview([onCard('2026-12', 50)]).missing).toEqual([{ source: SOURCE.MAX, open: true }]);
    expect(overview([onCard('2026-11', 50)], '2026-11').missing).toEqual([]);
  });
});

describe('the average', () => {
  test('is over the three months before, whatever happened in this one', () => {
    const list = [spend('2026-08', 9999), spend('2026-09', 100), spend('2026-10', 200), spend('2026-11', 600), spend('2026-12', 1)];
    expect(overview(list).average).toEqual({ agorot: 30000, months: 3 });
  });

  test('leaves out months without spending and months whose own statement is missing', () => {
    // October has no statement, between two that were imported.
    const list = [onCard('2026-09', 100), spend('2026-10', 5), onCard('2026-11', 300)];
    expect(overview(list).average).toEqual({ agorot: 20000, months: 2 });
  });

  test('a card that is not used any more leaves no month out', () => {
    const list = [onCard('2026-08', 50), spend('2026-09', 100), spend('2026-10', 200), spend('2026-11', 600)];
    expect(overview(list)).toMatchObject({ missing: [], average: { agorot: 30000, months: 3 } });
  });

  test('there is none for the first month', () => {
    expect(overview([spend('2026-12', 1)]).average).toBeNull();
  });
});

describe('spendingByMonth', () => {
  test('six months up to this one, oldest first, with the ones that are only partial marked', () => {
    const list = [onCard('2026-10', 100), onCard('2026-11', 300), onCard('2026-11', 50, TYPE.INCOME), spend('2026-12', 20)];
    const result = spendingByMonth(list, '2026-11', TODAY);
    expect(result.map((m) => m.month)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(result.map((m) => m.spent)).toEqual([0, 0, 0, 10000, 25000, 2000]);
    expect(result.map((m) => m.partial)).toEqual([false, false, false, false, false, true]);
  });

  test('an older month is the last one shown', () => {
    expect(spendingByMonth([], '2026-03', TODAY).map((m) => m.month)).toEqual(['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']);
  });
});
