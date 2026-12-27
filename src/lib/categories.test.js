import {
  cleanCategoryName,
  categoryKey,
  findCategory,
  hasCategory,
  resolveCategory,
  dedupeCategories,
  frequentCategories,
  categoriesIn,
} from './categories';
import { TYPE, SOURCE, UNCATEGORIZED } from '../constants';

describe('cleanCategoryName', () => {
  test('trims and collapses inner whitespace but keeps the case', () => {
    expect(cleanCategoryName('  Food   and  Drink ')).toBe('Food and Drink');
    expect(cleanCategoryName('\tFood\n')).toBe('Food');
  });

  test('handles empty and non-string input', () => {
    expect(cleanCategoryName('')).toBe('');
    expect(cleanCategoryName(null)).toBe('');
    expect(cleanCategoryName(undefined)).toBe('');
    expect(cleanCategoryName(42)).toBe('42');
  });

  test('normalises Unicode so composed and decomposed forms are the same', () => {
    expect(cleanCategoryName('Café')).toBe('Café');
  });
});

describe('categoryKey', () => {
  test('is case-insensitive and ignores extra spaces', () => {
    expect(categoryKey(' FOOD  Court ')).toBe(categoryKey('food court'));
  });

  test('Hebrew names compare by their letters', () => {
    expect(categoryKey(' מזון  וצריכה ')).toBe(categoryKey('מזון וצריכה'));
  });
});

describe('findCategory / hasCategory', () => {
  const names = ['Food', 'מזון וצריכה', 'Travel'];

  test('matches regardless of case, spacing and edges', () => {
    expect(findCategory(names, 'food')).toBe('Food');
    expect(findCategory(names, '  FOOD ')).toBe('Food');
    expect(findCategory(names, ' מזון   וצריכה')).toBe('מזון וצריכה');
    expect(hasCategory(names, 'travel')).toBe(true);
  });

  test('returns undefined for unknown, blank or missing input', () => {
    expect(findCategory(names, 'Sports')).toBeUndefined();
    expect(findCategory(names, '')).toBeUndefined();
    expect(findCategory(names, '   ')).toBeUndefined();
    expect(findCategory(undefined, 'food')).toBeUndefined();
    expect(hasCategory(names, 'Sports')).toBe(false);
  });

  test('a substring is not a match', () => {
    expect(hasCategory(names, 'Foo')).toBe(false);
  });
});

describe('resolveCategory', () => {
  test('uses the existing spelling when the category already exists', () => {
    expect(resolveCategory(['Food'], 'food')).toBe('Food');
    expect(resolveCategory(['  Food '], ' FOOD')).toBe('Food');
  });

  test('uses the cleaned input for a new category', () => {
    expect(resolveCategory(['Food'], '  New   thing ')).toBe('New thing');
    expect(resolveCategory([], 'Anything')).toBe('Anything');
  });
});

describe('dedupeCategories', () => {
  test('keeps the first spelling of each category and drops blanks', () => {
    expect(dedupeCategories(['Food', 'food', ' FOOD ', 'Travel', '', '  ', 'travel'])).toEqual(['Food', 'Travel']);
  });

  test('does not mutate its input and tolerates undefined', () => {
    const input = ['a', 'A'];
    dedupeCategories(input);
    expect(input).toEqual(['a', 'A']);
    expect(dedupeCategories(undefined)).toEqual([]);
  });
});

describe('frequentCategories', () => {
  const tx = (category, extra = {}) => ({ type: TYPE.EXPENSE, category, ...extra });
  const card = (category, extra) => tx(category, { source: SOURCE.MAX, ...extra });

  test('the most used categories of the chosen type come first', () => {
    const list = [tx('gifts'), tx('rent'), tx('rent'), tx('salary', { type: TYPE.INCOME })];
    expect(frequentCategories(list, TYPE.EXPENSE)).toEqual(['rent', 'gifts']);
    expect(frequentCategories(list, TYPE.INCOME)).toEqual(['salary']);
  });

  test('manual entries rank before card charges, which only fill the remaining places', () => {
    const list = [card('fuel'), card('food'), card('food'), card('food'), tx('gifts'), tx('rent'), tx('rent')];
    expect(frequentCategories(list, TYPE.EXPENSE, 3)).toEqual(['rent', 'gifts', 'food']);
  });

  test('the same category in another spelling is counted once, and blanks are left out', () => {
    const list = [tx('Food'), tx(' food '), tx('rent'), tx(''), tx(undefined)];
    expect(frequentCategories(list, TYPE.EXPENSE)).toEqual(['Food', 'rent']);
  });

  test('a card refund does not make its category an income category', () => {
    expect(frequentCategories([card('clothes', { type: TYPE.INCOME })], TYPE.INCOME)).toEqual([]);
  });

  test('no transactions means no suggestions', () => {
    expect(frequentCategories([], TYPE.EXPENSE)).toEqual([]);
  });
});

describe('categoriesIn', () => {
  test('each category once, most used first, with one label for transactions that have none', () => {
    const list = ['food', 'rent', ' Food ', '', undefined, 'food', null].map((category) => ({ category }));
    expect(categoriesIn(list)).toEqual(['food', UNCATEGORIZED, 'rent']);
    expect(categoriesIn([])).toEqual([]);
  });
});
