import dayjs from 'dayjs';
import { categoryKey, cleanCategoryName } from '../lib/categories';
import { categorizeMerchant, normalizeMerchantName } from '../lib/categorize';
import { getAgorot } from '../lib/money';
import { addMonths, monthsBetween } from '../lib/months';
import { importedStatements, statementMonth } from '../lib/statements';
import { monthOf, purchaseDay } from '../lib/transactions';
import { TYPE } from '../constants';

// Finds what is charged every month: subscriptions, and fixed costs such as rent. A recurring charge is
//   - one charge a month at the same merchant,
//   - for a similar amount (see compare),
//   - on about the same day of the month (see isRegular),
//   - on at least MIN_MONTHS card statements in a row,
//   - and still there on the latest statement of that card that was already charged. A statement that was
//     not imported yet, or is still open, does not count against it. It goes away with a card that is not
//     used any more.
// Purchases in installments look the same but are left out (see isInstallment). Manual entries go by
// their category and by calendar months, on any day; the current month may still be missing.
// Known gap: a bill that comes every second month is not found.
const MIN_MONTHS = 3;

// Two charges in a row have the same price up to 5% or 2 shekels apart (exchange rates, tiny prices). One
// bigger step of up to 30% is a price change, so an increase does not hide a subscription.
const SAME_PRICE_RATIO = 0.05;
const SAME_PRICE_AGOROT = 200;
const PRICE_CHANGE_RATIO = 0.3;

function compare(older, newer) {
  const difference = Math.abs(newer - older);
  if (difference <= Math.max(older * SAME_PRICE_RATIO, SAME_PRICE_AGOROT)) return 'same';
  return difference <= older * PRICE_CHANGE_RATIO ? 'price change' : 'different';
}

// A subscription comes a month after the last one, give or take a few days. A fuel station visited once a
// month does not. monthsApart is more than one when a statement in between was never imported.
const DAYS_IN_MONTH = 30.4;
const MAX_DAYS_OFF = 6;

function isRegular(older, newer, monthsApart) {
  const days = dayjs(purchaseDay(newer)).diff(purchaseDay(older), 'day');
  return Math.abs(days - monthsApart * DAYS_IN_MONTH) <= MAX_DAYS_OFF;
}

// The cost of having a home and obligations, which nobody cancels to save money. Recognised by the
// built-in category of the merchant or of the category, or by these words in either.
const FIXED_COST_CATEGORIES = ['חשבונות', 'ביטוח'];
const FIXED_COST_WORDS = ['שכר דירה', 'שכירות', 'משכנתא', 'הלוואה', 'הלוואות'];

function isFixedCost({ merchant = '', category = '' }) {
  const builtIn = categorizeMerchant(merchant) || categorizeMerchant(category);
  return FIXED_COST_CATEGORIES.includes(cleanCategoryName(category))
    || FIXED_COST_CATEGORIES.includes(builtIn)
    || FIXED_COST_WORDS.some((word) => `${category} ${merchant}`.includes(word));
}

// Every payment of a purchase in installments carries the date of the purchase. So it is one when the
// same date is on several statements, or when the date is long before the statement (only the last
// payments were imported). Nothing else that the importer saves tells installments apart.
//   sameDay  the charges of this merchant that were bought on the same day, this one included
function isInstallment(tx, sameDay) {
  const month = statementMonth(tx);
  return purchaseDay(tx).slice(0, 7) < addMonths(month, -1) || sameDay.some((other) => statementMonth(other) !== month);
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

// The newest unbroken row of months with one charge each that go together, or null when it is too short.
//   monthOfCharge             the month a charge belongs to
//   monthBefore               the month that has to come before a given one
//   fits(older, newer)        whether two charges in a row can be the same subscription, besides the amount
function latestRow(charges, monthOfCharge, monthBefore, fits = () => true) {
  const byMonth = groupBy(charges, monthOfCharge);
  const lastMonth = [...byMonth.keys()].sort().pop();
  let previousAgorot = null;
  const row = []; // newest first
  for (let month = lastMonth; byMonth.get(month)?.length === 1; month = monthBefore(month)) {
    const [charge] = byMonth.get(month);
    if (row.length > 0) {
      const newer = row[row.length - 1];
      const step = compare(getAgorot(charge), getAgorot(newer));
      const secondChange = step === 'price change' && previousAgorot !== null;
      if (step === 'different' || secondChange || !fits(charge, newer)) break;
      if (step === 'price change') previousAgorot = getAgorot(charge);
    }
    row.push(charge);
  }
  return row.length < MIN_MONTHS ? null : { agorot: getAgorot(row[0]), previousAgorot, months: row.length, lastMonth };
}

// Returns, most expensive first:
//   [{ name, source, agorot, previousAgorot, yearlyAgorot, months, lastMonth, isFixedCost }]
//   source          the card, or null for manual entries
//   agorot          the latest charge; previousAgorot is the price before it changed, or null
//   months          how many months in a row it was found
export function findRecurringCharges(transactions, today = dayjs().format('YYYY-MM-DD')) {
  const expenses = transactions.filter((tx) => tx.type === TYPE.EXPENSE && monthOf(tx) && getAgorot(tx) > 0);
  const describe = (row, latest, name) => ({
    name, source: latest.source ?? null, ...row, yearlyAgorot: row.agorot * 12, isFixedCost: isFixedCost(latest),
  });
  const found = [];

  const statements = importedStatements(transactions, today);
  const onCards = expenses.filter((tx) => tx.source && normalizeMerchantName(tx.merchant));
  for (const sameMerchant of groupBy(onCards, (tx) => `${tx.source}|${normalizeMerchantName(tx.merchant)}`).values()) {
    const { months, lastClosed, inUse } = statements[sameMerchant[0].source];
    if (!inUse) continue;
    const byDay = groupBy(sameMerchant, purchaseDay);
    const charges = sameMerchant.filter((tx) => !isInstallment(tx, byDay.get(purchaseDay(tx))));
    const row = latestRow(
      charges,
      statementMonth,
      (month) => months[months.indexOf(month) - 1],
      (older, newer) => isRegular(older, newer, monthsBetween(statementMonth(older), statementMonth(newer)))
    );
    if (!row || row.lastMonth < (lastClosed ?? '')) continue;
    const latest = charges.find((tx) => statementMonth(tx) === row.lastMonth);
    found.push(describe(row, latest, latest.merchant.trim()));
  }

  const lastFullMonth = addMonths(today.slice(0, 7), -1);
  const byHand = expenses.filter((tx) => !tx.source && categoryKey(tx.category));
  for (const charges of groupBy(byHand, (tx) => categoryKey(tx.category)).values()) {
    const row = latestRow(charges, monthOf, (month) => addMonths(month, -1));
    if (!row || row.lastMonth < lastFullMonth) continue;
    const latest = charges.find((tx) => monthOf(tx) === row.lastMonth);
    found.push(describe(row, latest, cleanCategoryName(latest.category)));
  }

  return found.sort((a, b) => b.yearlyAgorot - a.yearlyAgorot);
}
