// Single-pass summaries of a transaction list. Amounts are exact integer agorot (see money.js).
import { getAgorot } from './money';
import { TYPE, UNCATEGORIZED } from '../constants';

// Bucket key for a Date: year and zero-based month. Matches how the charts pick a month.
export const monthKeyOf = (date) => `${date.getFullYear()}-${date.getMonth()}`;

// A credit on a card statement gives money back for something that was bought. The importer stores it
// with the income type, and only imported transactions have a source, so nothing has to be written to
// tell them apart. (Imports from before March 2026 have no source: their refunds still look like income.)
export const isRefund = (tx) => tx.type === TYPE.INCOME && Boolean(tx.source);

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

// Group transactions by calendar day (key "YYYY-MM-DD") for one month ("YYYY-MM"), oldest day first.
// Transactions with a missing or invalid date are left out; an empty month selects nothing.
// The order inside a day is the input order.
// Intentional: the month view lists days oldest first (like a statement), while the search view
// (groupTransactionsByDay below) lists them newest first.
export function groupTransactionsByDate(transactions, selectedMonth) {
  const groups = {};
  if (!selectedMonth) return groups;

  const [year, month] = selectedMonth.split('-');
  for (const tx of transactions || []) {
    if (!tx.date) continue;

    const txDate = new Date(tx.date);
    if (Number.isNaN(txDate.getTime())) continue;

    if (
      txDate.getFullYear().toString() !== year ||
      (txDate.getMonth() + 1).toString().padStart(2, '0') !== month
    ) {
      continue;
    }

    const key = txDate.toISOString().split('T')[0];
    (groups[key] = groups[key] || []).push(tx);
  }
  // The keys are YYYY-MM-DD strings, so a plain string sort is chronological.
  const sorted = {};
  for (const key of Object.keys(groups).sort()) sorted[key] = groups[key];
  return sorted;
}

// Group transactions by calendar day (key "YYYY-MM-DD") across all months, newest day first.
// Intentional: this is the opposite direction of groupTransactionsByDate (month view, oldest first).
// Used for search results. Missing or invalid dates are left out; the order inside a day is the
// input order.
export function groupTransactionsByDay(transactions) {
  const groups = {};
  for (const tx of transactions || []) {
    if (!tx.date) continue;
    const txDate = new Date(tx.date);
    if (Number.isNaN(txDate.getTime())) continue;
    const key = txDate.toISOString().split('T')[0];
    (groups[key] = groups[key] || []).push(tx);
  }
  const sorted = {};
  for (const key of Object.keys(groups).sort().reverse()) sorted[key] = groups[key];
  return sorted;
}
