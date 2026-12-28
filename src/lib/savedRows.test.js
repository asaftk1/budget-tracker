import { splitSavedRows } from './savedRows';
import { buildTransactionId } from './transactionId';
import { SOURCE, TYPE } from '../constants';

// A row as readStatement returns it, at a place in the file.
const row = (place, fields = {}) => {
  const data = {
    uid: 'u1', source: SOURCE.MAX, type: TYPE.EXPENSE, merchant: 'Cafe', amount: 20, amountAgorot: 2000,
    date: '2026-11-30', originalDate: '2026-11-05', chargeDate: '2026-12-10', category: 'c', ...fields,
  };
  const { uid, source, date, merchant, amount } = data;
  return { id: buildTransactionId({ uid, source, date, merchant, amount, rowKey: `Sheet#${place}` }), data };
};
const asSaved = ({ id, data }, edits) => ({ id, ...data, ...edits });
const split = (pending, saved) => {
  const { fresh, existing } = splitSavedRows(pending, saved);
  return [fresh.map((r) => pending.indexOf(r)), existing];
};

test('everything is new when nothing is saved', () => {
  expect(split([row(0), row(1, { merchant: 'Shop' })], [])).toEqual([[0, 1], 0]);
});

test('the same file again has nothing new', () => {
  const file = [row(0), row(1, { merchant: 'Shop' })];
  expect(split(file, file.map((r) => asSaved(r)))).toEqual([[], 2]);
});

test('rows that moved down because newer ones came above them are not new', () => {
  const saved = [row(0), row(1, { merchant: 'Shop' })].map((r) => asSaved(r));
  const newer = [row(0, { merchant: 'New', originalDate: '2026-11-28' }), row(1), row(2, { merchant: 'Shop' })];
  expect(split(newer, saved)).toEqual([[0], 2]);
});

test('two identical purchases are two transactions, and a third one is new', () => {
  expect(split([row(0), row(1)], [])).toEqual([[0, 1], 0]);
  const saved = [asSaved(row(0)), asSaved(row(1))];
  expect(split([row(1), row(2)], saved)).toEqual([[], 2]);
  expect(split([row(0), row(1), row(2)], saved)[0]).toHaveLength(1);
});

test('one saved transaction accounts for one row only, whichever row has its id', () => {
  // The second row has the id of the saved one. The first must not take it by its content.
  const [fresh, existing] = split([row(5), row(0)], [asSaved(row(0))]);
  expect([fresh, existing]).toEqual([[0], 1]);
});

test('a transaction whose amount, date or type was edited is recognised in the same file', () => {
  const file = [row(0), row(1, { merchant: 'Shop' }), row(2, { merchant: 'Gym' })];
  const saved = [
    asSaved(file[0], { amount: 5, amountAgorot: 500 }),
    asSaved(file[1], { date: '2026-10-01' }),
    asSaved(file[2], { type: TYPE.INCOME }),
  ];
  expect(split(file, saved)).toEqual([[], 3]);
});

test('an edited date or category does not hide a row that moved', () => {
  const saved = [asSaved(row(0), { date: '2026-10-01', category: 'mine' })];
  expect(split([row(3)], saved)).toEqual([[], 1]);
});

test('an installment on the next statement is new, although its purchase date is the same', () => {
  const next = row(0, { date: '2026-12-31', chargeDate: '2027-01-10' });
  expect(split([next], [asSaved(row(0))])).toEqual([[0], 0]);
});

test.each([
  ['card', { source: SOURCE.ISRACARD }],
  ['purchase date', { originalDate: '2026-11-06' }],
  ['merchant', { merchant: 'Other' }],
  ['amount', { amount: 20.01, amountAgorot: 2001 }],
  ['direction (a refund of the purchase)', { type: TYPE.INCOME }],
])('another %s is another transaction', (name, fields) => {
  expect(split([row(4, fields)], [asSaved(row(0))])).toEqual([[0], 0]);
});

test('a saved transaction with only the old amount field is recognised; manual entries never are', () => {
  expect(split([row(1)], [asSaved(row(0), { amountAgorot: undefined })])).toEqual([[], 1]);
  expect(split([row(1)], [asSaved(row(0), { id: 'manual', source: undefined })])).toEqual([[0], 0]);
});
