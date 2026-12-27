import { UNCATEGORIZED } from '../constants';
import { categoryKey } from './categories';
import { purchaseDay } from './transactions';

// Search filter for the transactions page.
//   filters: { text, category, from, to }
//     text      case-insensitive substring over merchant, description and category
//     category  the same category as this name (case and spacing ignored); UNCATEGORIZED finds the
//               transactions that have none
//     from, to  inclusive "YYYY-MM-DD" bounds on the day of the purchase, the date the list shows;
//               either may be empty

export const EMPTY_FILTERS = { text: '', category: '', from: '', to: '' };

const norm = (value) => categoryKey(value);

// True when at least one filter is set (blank strings do not count).
export function hasActiveFilter(filters) {
  const f = { ...EMPTY_FILTERS, ...filters };
  return Boolean(norm(f.text) || norm(f.category) || f.from || f.to);
}

// The transactions that match every set filter, in their original order. With no filter set it
// returns all of them. A transaction without a usable date never matches a date bound.
// Missing fields (older documents have no merchant or description) are treated as empty.
export function filterTransactions(transactions, filters) {
  const f = { ...EMPTY_FILTERS, ...filters };
  const text = norm(f.text);
  const category = norm(f.category);
  const { from, to } = f;
  if (!text && !category && !from && !to) return transactions || [];

  return (transactions || []).filter((tx) => {
    if (category && (norm(tx.category) || norm(UNCATEGORIZED)) !== category) return false;

    if (text) {
      const haystack = [tx.merchant, tx.description, tx.category].map(norm);
      if (!haystack.some((field) => field.includes(text))) return false;
    }

    if (from || to) {
      const key = purchaseDay(tx);
      if (!key) return false;
      if (from && key < from) return false;
      if (to && key > to) return false;
    }
    return true;
  });
}
