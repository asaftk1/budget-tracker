import { getAgorot } from './money';
import { statementMonth } from './statements';
import { dayKey } from './transactions';

// What a row of a statement says, wherever it stands in the file. The month of the statement is part of it,
// because every installment carries the date of the purchase.
const contentKey = (tx) =>
  JSON.stringify([tx.source, statementMonth(tx), dayKey(tx.originalDate), tx.merchant?.trim(), tx.type, getAgorot(tx)]);

// Tells the rows of a statement that are not saved yet from those that are, so that importing never changes
// a saved transaction and never adds it again:
//   pending   what readStatement returns
//   saved     the user's transactions, [{ id, ...fields }]
//   returns   { fresh, existing }: the rows to write, and how many were saved before
// A row is saved when its id is (the same place in the file, whatever was edited since), or else when a saved
// transaction says the same (the row moved). Each saved transaction stands for one row, so two identical
// purchases stay two. Known gap: a row that moved after its amount or type was edited comes in again.
export function splitSavedRows(pending, saved) {
  const pendingIds = new Set(pending.map(({ id }) => id));
  const savedIds = new Set(saved.map(({ id }) => id));

  const unclaimed = new Map(); // content -> how many saved transactions no row has claimed by id
  for (const tx of saved) {
    if (!tx.source || pendingIds.has(tx.id)) continue;
    const key = contentKey(tx);
    unclaimed.set(key, (unclaimed.get(key) ?? 0) + 1);
  }

  const fresh = pending.filter(({ id, data }) => {
    if (savedIds.has(id)) return false;
    const key = contentKey(data);
    const left = unclaimed.get(key) ?? 0;
    if (left > 0) unclaimed.set(key, left - 1);
    return left === 0;
  });
  return { fresh, existing: pending.length - fresh.length };
}
