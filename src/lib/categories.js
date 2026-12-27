import { UNCATEGORIZED } from '../constants';
import { isRefund } from './transactions';

// Category name helpers. One definition of "the same category", used by every page and hook,
// so uniqueness is case-insensitive and ignores extra spaces everywhere.

// Display form of a name: Unicode-normalised, trimmed, inner whitespace collapsed to one space.
export const cleanCategoryName = (name) =>
  String(name ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');

// Comparison key: two names are the same category when their keys are equal.
export const categoryKey = (name) => cleanCategoryName(name).toLowerCase();

// The existing name (as stored) that matches `name`, or undefined. names: array of strings.
export function findCategory(names, name) {
  const key = categoryKey(name);
  if (!key) return undefined;
  return (names || []).find((existing) => categoryKey(existing) === key);
}

export const hasCategory = (names, name) => findCategory(names, name) !== undefined;

// The spelling to store on a transaction: the existing category's spelling when there is one,
// otherwise the cleaned input.
export function resolveCategory(names, name) {
  const existing = findCategory(names, name);
  return existing !== undefined ? cleanCategoryName(existing) : cleanCategoryName(name);
}

// One entry per category (first spelling wins), blanks removed. For display lists only;
// stored categories are never changed.
export function dedupeCategories(names) {
  const seen = new Set();
  const result = [];
  for (const name of names || []) {
    const key = categoryKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(cleanCategoryName(name));
  }
  return result;
}

// The categories to offer as one-tap choices in the add form, most used first. Manual entries rank
// before card charges, because what gets typed by hand (rent, cash) differs from what a card brings.
export function frequentCategories(transactions, type, limit = 6) {
  const uses = new Map(); // category key -> { name, manual, total }
  for (const tx of transactions || []) {
    const key = categoryKey(tx.category);
    // The category of a refund is what was bought, not a kind of income.
    if (tx.type !== type || !key || isRefund(tx)) continue;

    const entry = uses.get(key) || { name: cleanCategoryName(tx.category), manual: 0, total: 0 };
    entry.total += 1;
    if (!tx.source) entry.manual += 1;
    uses.set(key, entry);
  }
  return [...uses.values()]
    .sort((a, b) => b.manual - a.manual || b.total - a.total)
    .slice(0, limit)
    .map((entry) => entry.name);
}

// The categories a list of transactions uses, most used first. Those without one count as UNCATEGORIZED.
export function categoriesIn(transactions) {
  const uses = new Map(); // category key -> { name, count }
  for (const tx of transactions) {
    const name = cleanCategoryName(tx.category) || UNCATEGORIZED;
    const entry = uses.get(categoryKey(name)) || { name, count: 0 };
    entry.count += 1;
    uses.set(categoryKey(name), entry);
  }
  return [...uses.values()].sort((a, b) => b.count - a.count).map((entry) => entry.name);
}
