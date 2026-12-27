import { addMonths, lastDayOf } from './months';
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
  return { from: `${first}-01`, to: lastDayOf(thisMonth) };
}

// The transactions that count in a period, both ends included.
export function inPeriod(transactions, { from, to }) {
  if (!from && !to) return transactions;
  return transactions.filter((tx) => {
    const day = dayKey(tx.date);
    return day && (!from || day >= from) && (!to || day <= to);
  });
}

// Income and spending by month, newest first: [{ month, income, spent, partial }]. Besides the months that have
// transactions these are the ones without any that lack a card statement: what was spent in them is not known.
//   transactions  the ones that count in the period { from, to }
//   statements    what importedStatements returns for all of them, to tell which months are partial
export function monthlyTotals(transactions, statements, { from, to }, today) {
  const byMonth = new Map();
  for (const tx of transactions) {
    const month = monthOf(tx);
    if (!month) continue;
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month).push(tx);
  }

  const isPartial = (month) => missingStatements(statements, month, today).length > 0;
  const months = new Set(byMonth.keys());
  const [firstStatement] = Object.values(statements).map((card) => card.months[0]).sort();
  for (let month = firstStatement; month && month <= today.slice(0, 7); month = addMonths(month, 1)) {
    // The charges of a statement are dated on the last day of its month.
    const inPeriodToo = (!from || lastDayOf(month) >= from) && (!to || lastDayOf(month) <= to);
    if (inPeriodToo && isPartial(month)) months.add(month);
  }

  return [...months].sort().reverse().map((month) => {
    const { totalIncome, totalExpense } = summarizeTransactions(byMonth.get(month));
    return { month, income: totalIncome, spent: totalExpense, partial: isPartial(month) };
  });
}
