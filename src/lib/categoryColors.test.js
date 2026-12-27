import { categoryColors } from './categoryColors';
import { categoryKey } from './categories';
import { CHART_COLORS, SOURCE, TYPE, UNCATEGORIZED } from '../constants';

const spend = (category, shekels, extra) => ({ type: TYPE.EXPENSE, category, amountAgorot: shekels * 100, date: '2026-04-03', ...extra });
const COLOURS = CHART_COLORS.palette.length;
const names = ['rent', 'food', 'fuel', 'bills', 'fun', 'clothes', 'gifts', 'pharmacy'];
// The first is the most expensive.
const ranked = (list) => list.map((name, i) => spend(name, 1000 - i * 10));

test('the biggest categories get a colour each, all different; the others have none', () => {
  const colors = categoryColors(ranked(names));
  expect([...colors.keys()].sort()).toEqual(names.slice(0, COLOURS).sort());
  expect(new Set(colors.values()).size).toBe(COLOURS);
});

test('a category keeps its colour when the same categories change places', () => {
  const top = names.slice(0, COLOURS);
  const before = categoryColors(ranked(names));
  for (const order of [[...top].reverse(), [...top.slice(2), ...top.slice(0, 2)]]) {
    const after = categoryColors(ranked([...order, ...names.slice(COLOURS)]));
    for (const name of top) expect(after.get(name)).toBe(before.get(name));
  }
});

test('letter case and spaces do not change it', () => {
  const [plain, other] = [categoryColors([spend('Food Shop', 5)]), categoryColors([spend(' food  shop ', 5)])];
  expect(plain.get(categoryKey('Food Shop'))).toBeTruthy();
  expect(other).toEqual(plain);
});

test('what has no category, no spending or only income has no colour', () => {
  const colors = categoryColors([
    spend('', 500), spend('food', 10), spend('back', 30, { source: SOURCE.MAX }),
    { ...spend('back', 40, { source: SOURCE.MAX }), type: TYPE.INCOME }, { ...spend('pay', 9000), type: TYPE.INCOME },
  ]);
  expect([...colors.keys()]).toEqual(['food']);
  expect(colors.has(categoryKey(UNCATEGORIZED))).toBe(false);
  expect(categoryColors([]).size).toBe(0);
});
