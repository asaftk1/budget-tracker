import { addMonths, monthsBetween } from './months';
import { dayKey, monthOf } from './transactions';

// What can be known about the card statements that were imported, from the transactions themselves.

// The month of the statement a transaction came on, or null for a manual entry. A statement covers the
// month before its charge. The charge date is used rather than the date, which the user can edit.
export function statementMonth(tx) {
  if (!tx.source) return null;
  const charged = dayKey(tx.chargeDate);
  return charged ? addMonths(charged.slice(0, 7), -1) : monthOf(tx);
}

// A card without a charge for this many full months in a row was not used in them. A shorter break is taken
// for files that were not imported.
const IDLE_MONTHS = 3;

// after is the next statement, or this month, which is not over and so does not count as one without charges.
const wasIdle = (before, after) => monthsBetween(before, after) > IDLE_MONTHS;

// { [source]: { months, lastClosed, inUse } }
//   months      the months that have a statement, oldest first
//   lastClosed  the latest one whose charge date has passed, or null. A statement exported before that is
//               still open: more charges can follow, so something missing from it means nothing yet.
//   inUse       false once the card had no charge for IDLE_MONTHS, until it is used again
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
  for (const card of Object.values(statements)) {
    card.months = [...card.months].sort();
    card.inUse = !wasIdle(card.months[card.months.length - 1], today.slice(0, 7));
  }
  return statements;
}

// The card statements that a month's numbers still lack: [{ source, open }]. open means a file was
// imported before the charge date, so more charges can follow; otherwise no file was imported at all.
//   statements  what importedStatements returns. It goes over all the transactions, so it is worked out once
export function missingStatements(statements, month, today) {
  const thisMonth = today.slice(0, 7);
  if (month > thisMonth) return [];
  return Object.entries(statements).flatMap(([source, { months, lastClosed }]) => {
    if (months.includes(month)) return month > (lastClosed ?? '') ? [{ source, open: true }] : [];
    const before = months.filter((other) => other < month).pop();
    const after = months.find((other) => other > month) ?? thisMonth;
    return before && !wasIdle(before, after) ? [{ source, open: false }] : [];
  });
}
