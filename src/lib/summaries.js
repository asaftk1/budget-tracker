// Single-pass summaries of a transaction list. Amounts are exact integer agorot (see money.js).
import { categoryKey, cleanCategoryName } from './categories';
import { getAgorot } from './money';
import { isRefund } from './transactions';
import { TYPE, UNCATEGORIZED } from '../constants';

// One pass over the transactions. Returns:
//   totalIncome, totalExpense      integer agorot
//   expensesByCategory             { [category]: agorot }, uncategorised under UNCATEGORIZED
// A refund is not income. It lowers the spending of the category it appears in, so the expense figures can
// be zero or negative (bought in one month, returned in the next). Names that differ only in case or spaces are
// one category, everywhere in the app.
export function summarizeTransactions(transactions) {
  let totalIncome = 0;
  let totalExpense = 0;
  const expensesByCategory = {};
  const spelling = new Map(); // category key -> the way it was written first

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
      const key = categoryKey(tx.category);
      if (!spelling.has(key)) spelling.set(key, cleanCategoryName(tx.category) || UNCATEGORIZED);
      const category = spelling.get(key);
      expensesByCategory[category] = (expensesByCategory[category] || 0) + agorot;
    }
  }

  return { totalIncome, totalExpense, expensesByCategory };
}

// Every category the transactions use, biggest first: { spending, income }, each [{ name, count, agorot }].
// Refunds lower the spending of their category, so it can be zero or in credit.
export function categoryTotals(transactions) {
  const groups = { spending: new Map(), income: new Map() };
  for (const tx of transactions) {
    if (tx.type !== TYPE.INCOME && tx.type !== TYPE.EXPENSE) continue;
    const refund = isRefund(tx);
    const group = tx.type === TYPE.INCOME && !refund ? groups.income : groups.spending;
    const name = cleanCategoryName(tx.category) || UNCATEGORIZED;
    const entry = group.get(categoryKey(name)) || { name, count: 0, agorot: 0 };
    entry.count += 1;
    entry.agorot += refund ? -getAgorot(tx) : getAgorot(tx);
    group.set(categoryKey(name), entry);
  }
  const ranked = (group) => [...group.values()].sort((a, b) => b.agorot - a.agorot);
  return { spending: ranked(groups.spending), income: ranked(groups.income) };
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
