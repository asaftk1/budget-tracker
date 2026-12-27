import { dayKey, isRefund, monthOf, purchaseDay, sortByPurchaseDay, transactionName } from './transactions';
import { SOURCE, TYPE } from '../constants';

describe('dayKey', () => {
  test('reads plain dates and ISO timestamps', () => {
    expect(dayKey('2025-03-05')).toBe('2025-03-05');
    expect(dayKey('2025-03-05T23:59:59.000Z')).toBe('2025-03-05');
  });
  test('returns null for anything else', () => {
    for (const v of [undefined, null, '', 'x', 20250305, '2025-3-5', '03/05/2025', '2025-03-055']) {
      expect(dayKey(v)).toBeNull();
    }
  });
  // Formatting such a day throws, and one stored document would take the whole app down.
  test('a day that does not exist counts as none', () => {
    for (const v of ['2026-13-05', '2026-00-10', '2000-00-00', '2025-25-12', '2026-02-30', '2026-02-29', '2026-04-31T10:00:00Z']) {
      expect(dayKey(v)).toBeNull();
    }
    expect(dayKey('2028-02-29')).toBe('2028-02-29');
    expect(monthOf({ date: '2026-13-05' })).toBeNull();
    expect(purchaseDay({ date: '2026-11-30', originalDate: '2025-25-12' })).toBe('2026-11-30');
  });
});

describe('the day and the month of a transaction', () => {
  const bought = { date: '2026-11-30', originalDate: '2026-11-03' };

  test('it counts in the month of its date, and was bought on its original date', () => {
    expect(monthOf(bought)).toBe('2026-11');
    expect(purchaseDay(bought)).toBe('2026-11-03');
  });

  test('without an original date the purchase day is the date itself', () => {
    expect(purchaseDay({ date: '2026-11-05' })).toBe('2026-11-05');
    expect(purchaseDay({ date: '2026-11-05', originalDate: null })).toBe('2026-11-05');
    expect(purchaseDay({ date: '2026-11-05', originalDate: 'junk' })).toBe('2026-11-05');
  });

  test('a transaction without a usable date has neither', () => {
    expect(monthOf({ date: 'junk' })).toBeNull();
    expect(purchaseDay({})).toBeNull();
  });
});

describe('sortByPurchaseDay', () => {
  const list = [
    { id: 'end of month import', date: '2026-11-30', originalDate: '2026-11-20' },
    { id: 'manual', date: '2026-11-05' },
    { id: 'undated' },
    { id: 'installment from last year', date: '2026-11-30', originalDate: '2025-11-20' },
    { id: 'same day as manual', date: '2026-11-30', originalDate: '2026-11-05' },
  ];
  const ids = (options) => sortByPurchaseDay(list, options).map((tx) => tx.id);

  test('oldest purchase first, keeping the order inside a day; undated ones last', () => {
    expect(ids()).toEqual(['installment from last year', 'manual', 'same day as manual', 'end of month import', 'undated']);
  });

  test('newest first on request; undated ones are still last', () => {
    expect(ids({ newestFirst: true })).toEqual(['end of month import', 'manual', 'same day as manual', 'installment from last year', 'undated']);
  });

  test('does not change its input', () => {
    const before = [...list];
    sortByPurchaseDay(list);
    expect(list).toEqual(before);
  });
});

describe('isRefund', () => {
  test('a credit on a card statement is a refund; income entered by hand is not', () => {
    expect(isRefund({ type: TYPE.INCOME, source: SOURCE.MAX })).toBe(true);
    expect(isRefund({ type: TYPE.INCOME })).toBe(false);
    expect(isRefund({ type: TYPE.EXPENSE, source: SOURCE.MAX })).toBe(false);
  });
});

describe('transactionName', () => {
  test('the merchant, else the description, else the category', () => {
    expect(transactionName({ merchant: 'Shop', description: 'd', category: 'c' })).toBe('Shop');
    expect(transactionName({ description: 'Dinner', category: 'food' })).toBe('Dinner');
    expect(transactionName({ category: 'rent' })).toBe('rent');
    expect(transactionName({})).toBe('ללא שם');
  });
});
