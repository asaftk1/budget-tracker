// Single-pass summaries of a transaction list. Amounts are exact integer agorot (see money.js).
import { getAgorot } from './money';
import { isRefund } from './transactions';
import { TYPE, UNCATEGORIZED } from '../constants';

// Bucket key for a Date: year and zero-based month. Matches how the charts pick a month.
export const monthKeyOf = (date) => `${date.getFullYear()}-${date.getMonth()}`;

// One pass over the transactions. Returns:
//   totalIncome, totalExpense      integer agorot
//   expensesByCategory             { [category]: agorot }, uncategorised under UNCATEGORIZED
//   monthly                        { [monthKey]: { income, expense } } for the requested monthKeys
// A refund is not income. It lowers the spending of the category and month it appears in, so any of the
// expense figures can be zero or negative (bought in one month, returned in the next).
// monthKeys are monthKeyOf() strings; a transaction counts toward a month by its date, and one
// with an invalid or missing date still counts toward the totals and categories.
export function summarizeTransactions(transactions, monthKeys = []) {
  let totalIncome = 0;
  let totalExpense = 0;
  const expensesByCategory = {};
  const monthly = {};
  for (const key of monthKeys) monthly[key] = { income: 0, expense: 0 };
  const trackMonths = monthKeys.length > 0;

  for (const tx of transactions || []) {
    const { type } = tx;
    if (type !== TYPE.INCOME && type !== TYPE.EXPENSE) continue;
    const refund = isRefund(tx);
    const isIncome = type === TYPE.INCOME && !refund;

    const agorot = refund ? -getAgorot(tx) : getAgorot(tx);

    if (isIncome) {
      totalIncome += agorot;
    } else {
      totalExpense += agorot;
      const category = tx.category || UNCATEGORIZED;
      expensesByCategory[category] = (expensesByCategory[category] || 0) + agorot;
    }

    if (trackMonths) {
      const bucket = monthly[monthKeyOf(new Date(tx.date))];
      if (bucket) {
        if (isIncome) bucket.income += agorot;
        else bucket.expense += agorot;
      }
    }
  }

  return { totalIncome, totalExpense, expensesByCategory, monthly };
}

// Categories for a chart or a list of bars, biggest first. A category that refunds brought below zero has
// no share of the spending: it comes apart, as the amount credited. One that nets to zero is left out.
export function rankCategories(expensesByCategory) {
  const entries = Object.entries(expensesByCategory)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  return {
    spent: entries.filter(({ value }) => value > 0),
    credited: entries.filter(({ value }) => value < 0).map(({ name, value }) => ({ name, value: -value })).reverse(),
  };
}
