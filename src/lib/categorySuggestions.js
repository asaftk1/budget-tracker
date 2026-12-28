import { categoryKey, cleanCategoryName, findCategory } from './categories';
import { compileRules, matchRules, normalizeMerchantName } from './categorize';
import { getAgorot } from './money';
import { TYPE } from '../constants';

// The merchants that wait for a category, and a guess for each. Isracard prints no category on its statements.
// A guess is only ever offered to the user. What an import applies by itself is in categorize.js.

// Keywords by line of business, looser than the rules an import applies: "market" or "hotel" can mislead.
// Checked in order. Keywords of up to 4 characters match whole words only. Hebrew is user-facing data.
const BUSINESS_RULES = compileRules([
  { keywords: ['וטרינר', 'חיות', 'כלבים', 'petshop', 'pets'], category: 'חיות מחמד' },
  { keywords: ['תכשיט', 'צורפות', 'שעונים', 'נעלי', 'הנעלה', 'אופנה', 'אופנת', 'בגדי', 'הלבשה', 'ביגוד', 'jewel', 'shoes', 'fashion'], category: 'ביגוד והנעלה' },
  { keywords: ['ריהוט', 'רהיט', 'רהיטי', 'איקאה', 'ikea', 'הום סנטר', 'home center', 'כלי בית', 'מזרני', 'חומרי בניין', 'טמבור'], category: 'בית וריהוט' },
  { keywords: ['ספרים', 'סטימצקי', 'קולנוע', 'סינמה', 'cinema', 'תיאטרון', 'מוזיאון'], category: 'תרבות ופנאי' },
  { keywords: ['כושר', 'פילאטיס', 'ספורט', 'דקטלון', 'decathlon', 'fitness'], category: 'ספורט' },
  { keywords: ['מספרה', 'מספרת', 'ברבר', 'barber', 'קוסמטיק', 'מניקור', 'יופי', 'ספא'], category: 'פארם וטיפוח' },
  { keywords: ['מלון', 'hotel', 'booking', 'airbnb', 'אל על', 'ישראייר', 'ארקיע', 'wizz', 'תיירות', 'נסיעות'], category: 'נסיעות וחופשות' },
  { keywords: ['צהרון', 'גן ילדים', 'אוניברסיט', 'מכללה', 'מכללת', 'קורס', 'חוגים', 'בית ספר'], category: 'חינוך' },
  { keywords: ['מוסך', 'צמיגי', 'שטיפת'], category: 'דלק ורכב' },
  { keywords: ['פיזיותרפ', 'דנטל', 'מעבדת'], category: 'בריאות' },
  { keywords: ['עיריית', 'מועצה'], category: 'חשבונות' },
  { keywords: ['גלידה', 'גלידריה', 'קונדיטוריה', 'המבורגר', 'מזנון', 'restaurant', 'cafe', 'coffee'], category: 'מסעדות ובתי קפה' },
  { keywords: ['סופר', 'סופרמרקט', 'מינימרקט', 'מכולת', 'market', 'ירקות', 'אטליז', 'מעדני'], category: 'מזון וצריכה' },
]);

const needsCategory = (tx) => Boolean(normalizeMerchantName(tx.merchant)) && !cleanCategoryName(tx.category);

// Places that tell one branch from another. They are taken off the end of a name.
const PLACES = [
  'תל אביב', 'ירושלים', 'חיפה', 'ראשון לציון', 'ראשלצ', 'פתח תקווה', 'פתח תקוה', 'אשדוד', 'נתניה', 'באר שבע', 'בני ברק', 'חולון',
  'רמת גן', 'אשקלון', 'רחובות', 'בת ים', 'הרצליה', 'כפר סבא', 'חדרה', 'מודיעין', 'רעננה', 'לוד', 'רמלה', 'גבעתיים', 'נהריה',
  'הוד השרון', 'קרית אתא', 'קרית גת', 'קרית ביאליק', 'קרית מוצקין', 'אילת', 'עכו', 'כרמיאל', 'טבריה', 'נס ציונה', 'רמת השרון',
  'עפולה', 'נצרת', 'יבנה', 'אור יהודה', 'ראש העין', 'צפת', 'דימונה', 'tel aviv', 'tlv', 'jerusalem', 'haifa', 'netanya', 'eilat',
];

function wordsOf(name) {
  const words = normalizeMerchantName(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const text = words.join(' ');
  const place = PLACES.find((other) => text.endsWith(` ${other}`));
  return place ? words.slice(0, -place.split(' ').length) : words;
}

// The ids of the transactions of one merchant that have no category.
export const uncategorizedIds = (transactions, merchant) => {
  const key = normalizeMerchantName(merchant);
  return transactions.filter((tx) => needsCategory(tx) && normalizeMerchantName(tx.merchant) === key).map(({ id }) => id);
};

// [{ key, merchant, count, agorot }], one for each merchant without a category, the most expensive first.
// agorot is what was spent there, net of refunds.
export function merchantsToCategorize(transactions) {
  const merchants = new Map();
  for (const tx of transactions) {
    if (!needsCategory(tx)) continue;
    const key = normalizeMerchantName(tx.merchant);
    const entry = merchants.get(key) ?? { key, merchant: tx.merchant.trim(), count: 0, agorot: 0 };
    entry.count += 1;
    entry.agorot += (tx.type === TYPE.INCOME ? -1 : 1) * (getAgorot(tx) ?? 0);
    merchants.set(key, entry);
  }
  return [...merchants.values()].sort((a, b) => b.agorot - a.agorot);
}

// True when two names, without the place, look like branches of one business: they start with the same two words, or one of them
// is the beginning of the other ("Aroma" and "Aroma Express"). One shared word is not enough: it can be a
// person's first name.
function sameBusiness(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length === 0 || (short.length === 1 && short[0].length < 3)) return false;
  return short.slice(0, 2).every((word, i) => word === long[i]);
}

// Returns suggest(merchant) -> { category, like } or null. It looks at what the user chose for the same
// merchant, then for a branch of it (like is the name of that branch), then at the keywords. When the user's
// choices for the branches differ there is no telling, so they are not used.
//   categories  the names in use, so that a guess is spelled like the user's category
export function categorySuggester(transactions, categories = []) {
  const known = new Map(); // merchant key -> { merchant, words, category, date } of its latest transaction
  for (const tx of transactions) {
    const key = normalizeMerchantName(tx.merchant);
    const category = cleanCategoryName(tx.category);
    const date = String(tx.date ?? '');
    if (!key || !category || (known.has(key) && known.get(key).date >= date)) continue;
    known.set(key, { merchant: tx.merchant.trim(), words: wordsOf(key), category, date });
  }

  return (merchant) => {
    const same = known.get(normalizeMerchantName(merchant));
    if (same) return { category: same.category };

    const words = wordsOf(merchant);
    const branches = [...known.values()].filter((other) => sameBusiness(words, other.words));
    if (new Set(branches.map(({ category }) => categoryKey(category))).size === 1) {
      return { category: branches[0].category, like: branches[0].merchant };
    }

    const guess = matchRules(BUSINESS_RULES, merchant);
    return guess ? { category: findCategory(categories, guess) ?? guess } : null;
  };
}
