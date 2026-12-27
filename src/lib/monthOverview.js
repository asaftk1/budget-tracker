import { addMonths } from './months';
import { importedStatements, missingStatements } from './statements';
import { rankCategories, summarizeTransactions } from './summaries';
import { monthOf } from './transactions';

const inMonth = (transactions, month) => transactions.filter((tx) => monthOf(tx) === month);
const spentIn = (transactions, month) => summarizeTransactions(inMonth(transactions, month)).totalExpense;

// What the home screen says about one month. Amounts are integer agorot.
//   spent       spending minus refunds, so it can be zero or negative
//   income      money that came in, without refunds
//   left        income minus spending, or null when no income was recorded: "left" would only mislead
//   missing     the card statements these numbers still lack (see missingStatements)
//   average     { agorot, months } of the up to three months before that lack nothing, or null. It is a
//               reference only: a month that is not over cannot be compared to it
//   categories  see rankCategories
export function monthOverview(transactions, month, today) {
  const { totalIncome, totalExpense, expensesByCategory } = summarizeTransactions(inMonth(transactions, month));
  const statements = importedStatements(transactions, today);

  const complete = [1, 2, 3]
    .map((back) => addMonths(month, -back))
    .filter((other) => missingStatements(statements, other, today).length === 0)
    .map((other) => spentIn(transactions, other))
    .filter((spent) => spent > 0);

  return {
    spent: totalExpense,
    income: totalIncome,
    left: totalIncome > 0 ? totalIncome - totalExpense : null,
    missing: missingStatements(statements, month, today),
    average: complete.length > 0
      ? { agorot: Math.round(complete.reduce((sum, spent) => sum + spent, 0) / complete.length), months: complete.length }
      : null,
    categories: rankCategories(expensesByCategory),
  };
}

const MONTHS_SHOWN = 6;

// The spending of six months, oldest first: [{ month, spent, partial }]. They end with this month, or
// with the chosen one when it is older than that.
export function spendingByMonth(transactions, chosen, today) {
  const thisMonth = today.slice(0, 7);
  const last = chosen > addMonths(thisMonth, -MONTHS_SHOWN) ? thisMonth : chosen;
  const statements = importedStatements(transactions, today);
  return Array.from({ length: MONTHS_SHOWN }, (_, i) => addMonths(last, i - MONTHS_SHOWN + 1)).map((month) => ({
    month,
    spent: spentIn(transactions, month),
    partial: missingStatements(statements, month, today).length > 0,
  }));
}
