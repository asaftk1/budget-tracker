import * as XLSX from 'xlsx';
import { readStatement } from './importStatement';
import { FIXTURES } from './__fixtures__/xlsxFixtures';
import { SOURCE } from '../constants';

const workbook = (name) => XLSX.read(FIXTURES[name], { type: 'binary' });
const SEVERAL_SHEETS = 'max: several sheets, an empty one and one with only a header';
const read = (name, source, more) => readStatement(workbook(name), { source, uid: 'u1', ...more });

test('collects the rows of every sheet with the user on each, and counts the sheets without rows', () => {
  const { pending, emptySheets } = read(SEVERAL_SHEETS, SOURCE.MAX);
  expect(pending.map(({ data }) => [data.merchant, data.amountAgorot, data.date, data.uid])).toEqual([
    ['One', 1000, '2025-03-31', 'u1'],
    ['Two', 2000, '2025-04-30', 'u1'],
  ]);
  expect(emptySheets).toBe(2);
});

test('the ids never change: with other ids, a statement that is already saved would come in twice', () => {
  expect(read(SEVERAL_SHEETS, SOURCE.MAX).pending.map(({ id }) => id)).toEqual(['max_1kw1ewpyndr2g27b42p4zi', 'max_24jxsh2nshqlo1sww9vty']);
});

test('the categories the user saved for merchants are applied', () => {
  const { pending } = read(SEVERAL_SHEETS, SOURCE.MAX, { merchantCategoryMap: new Map([['two', 'mine']]) });
  expect(pending.map(({ data }) => data.category)).toEqual(['c', 'mine']);
});

test('the statement of another card gives nothing, and a skipped row is reported', () => {
  const ISRACARD_FILE = 'isracard: header block, two-digit years, amounts as text and numbers';
  expect(read(ISRACARD_FILE, SOURCE.ISRACARD).pending).toHaveLength(3);
  expect(read(ISRACARD_FILE, SOURCE.MAX).pending).toEqual([]);
  expect(read(SEVERAL_SHEETS, SOURCE.ISRACARD).pending).toEqual([]);

  const onWarn = jest.fn();
  read('max: strings, serials, signs, floats, Hebrew, blank rows', SOURCE.MAX, { onWarn });
  expect(onWarn.mock.calls.map(([code]) => code)).toContain('invalid-amount');
});
