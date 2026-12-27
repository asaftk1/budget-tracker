import { addMonths } from './months';
import { dayKey, monthOf } from './transactions';

// What can be known about the card statements that were imported, from the transactions themselves.

// The month of the statement a transaction came on, or null for a manual entry. A statement covers the
// month before its charge. The charge date is used rather than the date, which the user can edit.
export function statementMonth(tx) {
  if (!tx.source) return null;
  const charged = dayKey(tx.chargeDate);
  return charged ? addMonths(charged.slice(0, 7), -1) : monthOf(tx);
}

// { [source]: { months, lastClosed } }
//   months      the months that have a statement, oldest first
//   lastClosed  the latest one whose charge date has passed, or null. A statement exported before that is
//               still open: more charges can follow, so something missing from it means nothing yet.
export function importedStatements(transactions, today) {
  const statements = {};
  for (const tx of transactions) {
    const month = statementMonth(tx);
    if (!month) continue;
    const card = (statements[tx.source] ??= { months: new Set(), lastClosed: null });
    card.months.add(month);
    const closed = (dayKey(tx.chargeDate) ?? '') <= today;
    if (closed && month > (card.lastClosed ?? '')) card.lastClosed = month;
  }
  for (const card of Object.values(statements)) card.months = [...card.months].sort();
  return statements;
}
