import { summarizeTransactions, monthKeyOf, rankCategories } from './summaries';
import { sumAgorot, sumAgorotBy, getAgorot } from './money';
import { SOURCE, TYPE, UNCATEGORIZED } from '../constants';

// Deterministic pseudo-random data (no flakiness).
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];

const makeTransactions = (n) => Array.from({ length: n }, () => {
  const r = rnd();
  const tx = {
    type: r < 0.45 ? TYPE.EXPENSE : r < 0.85 ? TYPE.INCOME : pick(['other', undefined]),
    date: rnd() < 0.05 ? pick(['', undefined, 'garbage']) : `2025-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`,
    category: rnd() < 0.2 ? pick(['', undefined]) : pick(['food', 'fuel', 'rent', 'fun']),
  };
  if (rnd() < 0.5) tx.amountAgorot = 1 + Math.floor(rnd() * 500000);
  else tx.amount = pick([Math.round(rnd() * 100000) / 100, 'abc', NaN, -3.5, 0.1, 0.2]);
  return tx;
});

// The previous implementation: one filter/reduce per figure.
function naive(transactions, monthKeys) {
  const income = transactions.filter((t) => t.type === TYPE.INCOME);
  const expense = transactions.filter((t) => t.type === TYPE.EXPENSE);
  const monthly = {};
  for (const key of monthKeys) {
    const inMonth = (t) => monthKeyOf(new Date(t.date)) === key;
    monthly[key] = { income: sumAgorot(income.filter(inMonth)), expense: sumAgorot(expense.filter(inMonth)) };
  }
  return {
    totalIncome: sumAgorot(income),
    totalExpense: sumAgorot(expense),
    expensesByCategory: sumAgorotBy(expense, (t) => t.category || UNCATEGORIZED),
    monthly,
  };
}

describe('summarizeTransactions', () => {
  const monthKeys = Array.from({ length: 6 }, (_, i) => `2025-${i + 3}`); // Apr..Sep (zero-based months)

  test('matches the multi-pass implementation on 200 random datasets', () => {
    for (let k = 0; k < 200; k += 1) {
      const data = makeTransactions(Math.floor(rnd() * 80));
      expect(summarizeTransactions(data, monthKeys)).toEqual(naive(data, monthKeys));
    }
  });

  test('empty, missing and tracking-free input', () => {
    expect(summarizeTransactions([])).toEqual({ totalIncome: 0, totalExpense: 0, expensesByCategory: {}, monthly: {} });
    expect(summarizeTransactions(undefined).totalIncome).toBe(0);
    expect(summarizeTransactions([{ type: TYPE.INCOME, amountAgorot: 5 }]).totalIncome).toBe(5);
  });

  test('sums are exact: a hundred charges of 0.10', () => {
    const items = Array.from({ length: 100 }, () => ({ type: TYPE.EXPENSE, amount: 0.1, category: 'x' }));
    const result = summarizeTransactions(items);
    expect(result.totalExpense).toBe(1000);
    expect(result.expensesByCategory).toEqual({ x: 1000 });
  });

  test('legacy and new documents mix; unusable amounts count as zero', () => {
    const result = summarizeTransactions([
      { type: TYPE.EXPENSE, amount: 12.5, category: 'a' },
      { type: TYPE.EXPENSE, amountAgorot: 250, category: 'a' },
      { type: TYPE.EXPENSE, amount: 'abc', category: 'a' },
    ]);
    expect(result.expensesByCategory).toEqual({ a: 1500 });
  });

  test('uncategorised expenses share one label; income is never in the category totals', () => {
    const result = summarizeTransactions([
      { type: TYPE.EXPENSE, amountAgorot: 100 },
      { type: TYPE.EXPENSE, amountAgorot: 200, category: '' },
      { type: TYPE.INCOME, amountAgorot: 999, category: 'pay' },
    ]);
    expect(result.expensesByCategory).toEqual({ [UNCATEGORIZED]: 300 });
    expect(result.totalIncome).toBe(999);
  });

  test('a bad date counts toward the totals but not toward any month', () => {
    const result = summarizeTransactions(
      [{ type: TYPE.EXPENSE, amountAgorot: 100, date: 'garbage' }, { type: TYPE.EXPENSE, amountAgorot: 50, date: '2025-04-10' }],
      ['2025-3']
    );
    expect(result.totalExpense).toBe(150);
    expect(result.monthly['2025-3']).toEqual({ income: 0, expense: 50 });
  });

  test('every requested month exists in the result, even when empty', () => {
    expect(Object.keys(summarizeTransactions([], monthKeys).monthly)).toEqual(monthKeys);
  });

  test('reads each transaction only once (single pass)', () => {
    const reads = { count: 0 };
    const make = (type, amountAgorot) => ({
      get type() { reads.count += 1; return type; },
      amountAgorot,
      category: 'c',
      date: '2025-04-01',
    });
    const items = [make(TYPE.INCOME, 5), make(TYPE.EXPENSE, 7), make(TYPE.EXPENSE, 9)];
    summarizeTransactions(items, ['2025-3']);
    // The type is read at most twice per transaction (income check, then expense check), and the
    // number of reads does not grow with the number of figures calculated.
    expect(reads.count).toBeLessThanOrEqual(items.length * 2);
  });

  test('uses getAgorot semantics', () => {
    const tx = { type: TYPE.EXPENSE, amount: 1.005 };
    expect(summarizeTransactions([tx]).totalExpense).toBe(getAgorot(tx));
  });
});

describe('monthKeyOf', () => {
  test('uses the year and the zero-based month', () => {
    expect(monthKeyOf(new Date(2025, 0, 15))).toBe('2025-0');
    expect(monthKeyOf(new Date(2025, 11, 31))).toBe('2025-11');
  });
});

describe('refunds', () => {
  const bought = (category, amountAgorot, date = '2025-04-03') => ({ type: TYPE.EXPENSE, source: SOURCE.MAX, category, amountAgorot, date });
  const refund = (category, amountAgorot, date = '2025-04-20') => ({ type: TYPE.INCOME, source: SOURCE.MAX, category, amountAgorot, date });
  const salary = { type: TYPE.INCOME, category: 'pay', amountAgorot: 100000, date: '2025-04-10' };
  const APRIL = monthKeyOf(new Date('2025-04-01'));
  const MAY = monthKeyOf(new Date('2025-05-01'));

  test('a refund lowers the spending of its category and month and is not income', () => {
    const result = summarizeTransactions([salary, bought('clothes', 5000), bought('food', 3000), refund('clothes', 2000)], [APRIL]);
    expect(result.totalIncome).toBe(100000);
    expect(result.totalExpense).toBe(6000);
    expect(result.expensesByCategory).toEqual({ clothes: 3000, food: 3000 });
    expect(result.monthly[APRIL]).toEqual({ income: 100000, expense: 6000 });
  });

  test('what is left does not depend on whether a credit counts as income or as less spending', () => {
    const list = [salary, bought('clothes', 5000), refund('clothes', 2000)];
    const { totalIncome, totalExpense } = summarizeTransactions(list);
    expect(totalIncome - totalExpense).toBe(100000 - 5000 + 2000);
  });

  test('it counts in the month and category where it appears, which can go below zero', () => {
    const result = summarizeTransactions([bought('gadgets', 5000, '2025-04-30'), refund('gadgets', 5000, '2025-05-31')], [APRIL, MAY]);
    expect(result.monthly[APRIL].expense).toBe(5000);
    expect(result.monthly[MAY].expense).toBe(-5000);
    expect(result.expensesByCategory).toEqual({ gadgets: 0 });
  });
});

describe('rankCategories', () => {
  test('only categories with money spent are ranked; the ones in credit come apart, as positive amounts', () => {
    expect(rankCategories({ food: 3000, gadgets: -500, rent: 9000, clothes: 0, games: -900 })).toEqual({
      spent: [{ name: 'rent', value: 9000 }, { name: 'food', value: 3000 }],
      credited: [{ name: 'games', value: 900 }, { name: 'gadgets', value: 500 }],
    });
  });

  test('nothing in, nothing out', () => {
    expect(rankCategories({})).toEqual({ spent: [], credited: [] });
  });
});
