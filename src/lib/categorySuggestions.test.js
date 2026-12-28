import { categorySuggester, merchantsToCategorize, uncategorizedIds } from './categorySuggestions';
import { categorizeMerchant } from './categorize';
import { TYPE } from '../constants';

let nextId = 0;
const tx = (merchant, category = '', extra) => ({
  id: `t${(nextId += 1)}`, merchant, category, type: TYPE.EXPENSE, amountAgorot: 1000, source: 'isracard', date: '2026-11-30', ...extra,
});
const suggest = (merchant, transactions = [], categories = []) => categorySuggester(transactions, categories)(merchant);

describe('merchantsToCategorize', () => {
  test('one entry for a merchant with all its transactions, the most expensive first', () => {
    const list = [tx('Small'), tx('Cafe', '', { amountAgorot: 3000 }), tx(' cafe ', '  '), tx('Known', 'food')];
    expect(merchantsToCategorize(list)).toEqual([
      { key: 'cafe', merchant: 'Cafe', count: 2, agorot: 4000 },
      { key: 'small', merchant: 'Small', count: 1, agorot: 1000 },
    ]);
    expect(uncategorizedIds(list, 'CAFE')).toEqual([list[1].id, list[2].id]);
  });

  test('a refund is taken off; entries without a merchant are not listed', () => {
    const list = [tx('Shop', '', { amountAgorot: 5000 }), tx('Shop', '', { type: TYPE.INCOME, amountAgorot: 2000 }), tx(undefined)];
    expect(merchantsToCategorize(list)).toEqual([{ key: 'shop', merchant: 'Shop', count: 2, agorot: 3000 }]);
  });
});

describe('categorySuggester', () => {
  test('the latest choice for the same merchant comes first', () => {
    const list = [tx('Cafe Market', 'new', { date: '2026-11-30' }), tx('Cafe Market', 'old', { date: '2026-01-31' })];
    expect(suggest('cafe market', list)).toEqual({ category: 'new' });
  });

  test.each([
    ['Aroma Haifa', 'Aroma'],
    ['Aroma', 'Aroma Express'],
    ['Aroma Tel-Aviv', 'Aroma Haifa'],
    ['ארומה תל אביב', 'ארומה חיפה'],
    ['Big Shop - Haifa', 'Big Shop Tel Aviv'],
  ])('%s is taken for a branch of %s', (merchant, other) => {
    expect(suggest(merchant, [tx(other, 'mine')])).toEqual({ category: 'mine', like: other });
  });

  test.each([
    ['Daniel Shoarma', 'Daniel Metal', 'one shared word'],
    ['Aromatic', 'Aroma', 'part of a word'],
    ['AB Garage', 'AB', 'a very short name'],
  ])('%s is not a branch of %s (%s)', (merchant, other) => {
    expect(suggest(merchant, [tx(other, 'mine')])).toBeNull();
  });

  test('branches with different categories say nothing', () => {
    expect(suggest('Big Shop Eilat', [tx('Big Shop Haifa', 'a'), tx('Big Shop', 'b')])).toBeNull();
  });

  test.each([
    ['דניאל מתת תכשיטים בע', 'ביגוד והנעלה'],
    ['וטרינר הצפון', 'חיות מחמד'],
    ['אדן ספרים', 'תרבות ופנאי'],
    ['מספרת דני', 'פארם וטיפוח'],
    ['סופר שלי', 'מזון וצריכה'],
    ['IKEA NETANYA', 'בית וריהוט'],
  ])('%s is guessed from its line of business, and an import does not apply the guess', (merchant, category) => {
    expect(suggest(merchant)).toEqual({ category });
    expect(categorizeMerchant(merchant)).toBe('');
  });

  test('a guess is spelled like the category the user has', () => {
    expect(suggest('Hotel Pets', [], ['x', 'חיות  מחמד'])).toEqual({ category: 'חיות  מחמד' });
  });

  test('nothing to go by', () => {
    expect(suggest('qzxv unknown')).toBeNull();
  });
});
