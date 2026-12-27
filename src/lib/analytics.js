import dayjs from 'dayjs';
import { addMonths } from './months';
import { missingStatements } from './statements';
import { summarizeTransactions } from './summaries';
import { dayKey, monthOf } from './transactions';

const MONTHS_BACK = { month: 0, quarter: 2, half: 5 };

// The first and the last day of a period of the analytics page, both empty for "all". It lasts to the end of
// this month, because card charges are dated on the last day of the month they count in.
export function periodRange(period, today) {
  if (period === 'all') return { from: '', to: '' };
  const thisMonth = today.slice(0, 7);
  const first = period === 'year' ? `${thisMonth.slice(0, 4)}-01` : addMonths(thisMonth, -MONTHS_BACK[period]);
  return { from: `${first}-01`, to: dayjs(today).endOf('month').format('YYYY-MM-DD') };
}

// The transactions that count in a period, both ends included.
export function inPeriod(transactions, { from, to }) {
  if (!from && !to) return transactions;
  return transactions.filter((tx) => {
    const day = dayKey(tx.date);
    return day && (!from || day >= from) && (!to || day <= to);
  });
}

// Income and spending by month, newest first: [{ month, income, spent, partial }].
//   all  every transaction, to tell which months still lack a card statement (partial)
export function monthlyTotals(transactions, all, today) {
  const byMonth = new Map();
  for (const tx of transactions) {
    const month = monthOf(tx);
    if (!month) continue;
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month).push(tx);
  }
  return [...byMonth.keys()].sort().reverse().map((month) => {
    const { totalIncome, totalExpense } = summarizeTransactions(byMonth.get(month));
    return { month, income: totalIncome, spent: totalExpense, partial: missingStatements(all, month, today).length > 0 };
  });
}
