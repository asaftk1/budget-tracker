// Single-pass summaries of a transaction list. Amounts are exact integer agorot (see money.js).
import { getAgorot } from './money';
import { isRefund } from './transactions';
import { TYPE, UNCATEGORIZED } from '../constants';

// One pass over the transactions. Returns:
//   totalIncome, totalExpense      integer agorot
//   expensesByCategory             { [category]: agorot }, uncategorised under UNCATEGORIZED
// A refund is not income. It lowers the spending of the category it appears in, so the expense figures can
// be zero or negative (bought in one month, returned in the next).
export function summarizeTransactions(transactions) {
  let totalIncome = 0;
  let totalExpense = 0;
  const expensesByCategory = {};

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
  }

  return { totalIncome, totalExpense, expensesByCategory };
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
