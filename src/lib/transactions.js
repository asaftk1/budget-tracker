import { TYPE } from '../constants';

// Facts about a single transaction, shared by the screens. Days are "YYYY-MM-DD" and months "YYYY-MM"
// strings: they sort in calendar order and cannot shift with the time zone.

// The day of a stored date (a plain date or an ISO timestamp), or null when it has none. A day that does not
// exist (month 13, the 30th of February) counts as none: formatting one throws.
export function dayKey(date) {
  const match = typeof date === 'string' && /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(date);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const real = new Date(Date.UTC(year, month - 1, day));
  return real.getUTCMonth() === month - 1 && real.getUTCDate() === day ? date.slice(0, 10) : null;
}

// The month a transaction counts in. Card statements are imported with every row dated on the last day
// of the month they cover, so for those this is the month of the statement.
export const monthOf = (tx) => dayKey(tx.date)?.slice(0, 7) ?? null;

// The day something was bought: the date printed on the card statement when there is one. An installment
// keeps the date of the original purchase, which can be in an earlier year.
export const purchaseDay = (tx) => dayKey(tx.originalDate) ?? dayKey(tx.date);

// A copy ordered by purchase day. The order inside a day is the input order; undated ones come last.
export function sortByPurchaseDay(transactions, { newestFirst = false } = {}) {
  const direction = newestFirst ? -1 : 1;
  return transactions
    .map((tx) => ({ tx, day: purchaseDay(tx) }))
    .sort((a, b) => {
      if (a.day === b.day) return 0;
      if (!a.day || !b.day) return a.day ? -1 : 1;
      return (a.day < b.day ? -1 : 1) * direction;
    })
    .map(({ tx }) => tx);
}

// A credit on a card statement gives money back for something that was bought. The importer stores it
// with the income type, and only imported transactions have a source, so nothing has to be written to
// tell them apart. (Imports from before March 2026 have no source: their refunds still look like income.)
export const isRefund = (tx) => tx.type === TYPE.INCOME && Boolean(tx.source);

export const transactionName = (tx) => tx.merchant || tx.description || tx.category || 'ללא שם';
