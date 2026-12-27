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

// A card without any statement for this long is taken to be out of use, not missing one.
const MONTHS_IN_USE = 6;

// The card statements that a month's numbers still lack: [{ source, open }]. open means a file was
// imported before the charge date, so more charges can follow; otherwise no file was imported at all.
export function missingStatements(transactions, month, today) {
  if (month > today.slice(0, 7)) return [];
  return Object.entries(importedStatements(transactions, today)).flatMap(([source, { months, lastClosed }]) => {
    if (months.includes(month)) return month > (lastClosed ?? '') ? [{ source, open: true }] : [];
    const before = months.filter((other) => other < month).pop();
    return before && before >= addMonths(month, -MONTHS_IN_USE) ? [{ source, open: false }] : [];
  });
}
