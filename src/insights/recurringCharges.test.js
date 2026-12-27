import { findRecurringCharges } from './recurringCharges';
import { addMonths } from '../lib/months';
import { SOURCE, TYPE } from '../constants';

const TODAY = '2026-12-27';
const { ISRACARD, MAX } = SOURCE;

// A card charge the way the importer stores it: in the statement of `month`, charged on the 10th of the next one.
const charge = (merchant, month, shekels, { source = ISRACARD, day = '05', bought, category = 'x', type = TYPE.EXPENSE } = {}) => ({
  type, source, merchant, category, amountAgorot: Math.round(shekels * 100),
  date: `${month}-28`, originalDate: bought ?? `${month}-${day}`, chargeDate: `${addMonths(month, 1)}-10`,
});
// One charge in each month, with one amount or one per month.
const monthly = (merchant, months, shekels, options) =>
  months.map((month, i) => charge(merchant, month, Array.isArray(shekels) ? shekels[i] : shekels, options));
const manual = (category, date, shekels, extra) => ({ type: TYPE.EXPENSE, category, date, amountAgorot: shekels * 100, ...extra });

const AUG_TO_NOV = ['2026-08', '2026-09', '2026-10', '2026-11'];
// Something else on every statement, so that a missing charge is really missing and not a missing statement.
const everyStatement = (source = ISRACARD, months = AUG_TO_NOV) => months.flatMap((month) => [charge('Super', month, 300, { source, day: '02' }), charge('Super', month, 450, { source, day: '16' })]);
const find = (...lists) => findRecurringCharges(lists.flat(), TODAY);
const names = (...lists) => find(...lists).map((c) => c.name);

describe('what counts as a recurring charge', () => {
  test('one charge a month for the same amount, three statements in a row; the yearly cost comes with it', () => {
    expect(find(monthly('Netflix', AUG_TO_NOV, 54.9), everyStatement())).toEqual([
      { name: 'Netflix', source: ISRACARD, agorot: 5490, previousAgorot: null, yearlyAgorot: 65880, months: 4, lastMonth: '2026-11', isFixedCost: false },
    ]);
    expect(names(monthly('Netflix', AUG_TO_NOV.slice(1), 54.9))).toEqual(['Netflix']);
    expect(names(monthly('Netflix', AUG_TO_NOV.slice(2), 54.9), everyStatement())).toEqual([]);
  });

  test('a shop with several charges a month is not one, even when its monthly total is stable', () => {
    expect(names(everyStatement())).toEqual([]);
  });

  test('the most expensive per year comes first', () => {
    expect(names(monthly('Music', AUG_TO_NOV, 21.9), monthly('Gym', AUG_TO_NOV, 249), monthly('Films', AUG_TO_NOV, 54.9))).toEqual(['Gym', 'Films', 'Music']);
  });

  test('a merchant is the same one whatever its category, letter case or spaces', () => {
    const list = AUG_TO_NOV.map((month, i) => charge(['Netflix', ' NETFLIX', 'netflix ', 'Netflix'][i], month, 54.9, { category: `c${i}` }));
    expect(names(list, everyStatement())).toEqual(['Netflix']);
  });

  test('charges without a name, a valid date or an amount are left out', () => {
    expect(names(monthly('', AUG_TO_NOV, 10))).toEqual([]);
    expect(names(AUG_TO_NOV.map(() => manual('rent', 'junk', 100)))).toEqual([]);
    expect(names(monthly('Free', AUG_TO_NOV, 0))).toEqual([]);
  });

  test('refunds are not charges', () => {
    expect(names(monthly('Shop', AUG_TO_NOV, 50, { type: TYPE.INCOME }))).toEqual([]);
  });

  // Known gap, accepted for now: listed for Phase 3.
  test('a bill that comes every second month is not found', () => {
    expect(names(monthly('Water', ['2026-07', '2026-09', '2026-11'], 200), everyStatement(ISRACARD, ['2026-07', ...AUG_TO_NOV]))).toEqual([]);
  });
});

describe('a similar amount', () => {
  const found = (amounts) => names(monthly('Sub', AUG_TO_NOV, amounts), everyStatement()).length === 1;

  test('up to 5% or 2 shekels from the charge before it is the same price (exchange rates, small prices)', () => {
    expect(found([73.1, 74.4, 72.2, 71.9])).toBe(true);
    expect(found([100, 105, 100, 105])).toBe(true);
    expect(found([5, 7, 5, 7])).toBe(true);
  });

  test('one price change of up to 30% does not hide it, and the old price is reported', () => {
    const [sub] = find(monthly('Sub', AUG_TO_NOV, [54.9, 54.9, 69.9, 69.9]), everyStatement());
    expect(sub).toMatchObject({ agorot: 6990, previousAgorot: 5490, yearlyAgorot: 83880, months: 4 });
    expect(found([100, 100, 100, 130])).toBe(true);
    expect(found([130, 130, 130, 100])).toBe(true);
  });

  test('a bigger jump, or a different amount every month, is not a subscription', () => {
    expect(found([100, 100, 100, 131])).toBe(false);
    expect(found([95, 120, 98, 118])).toBe(false);
  });

  test('after a second price change only the months since the first one count', () => {
    const [sub] = find(monthly('Sub', ['2026-07', ...AUG_TO_NOV], [50, 60, 60, 70, 70]), everyStatement(ISRACARD, ['2026-07', ...AUG_TO_NOV]));
    expect(sub).toMatchObject({ months: 4, previousAgorot: 6000 });
  });
});

describe('a regular day', () => {
  const onDays = (days) => names(AUG_TO_NOV.map((month, i) => charge('Sub', month, 250, { day: days[i] })), everyStatement()).length === 1;

  test('a shop visited once a month on changing days is not a subscription, even for a similar amount', () => {
    expect(onDays(['20', '08', '26', '14'])).toBe(false);
  });

  test('a few days earlier or later is still regular', () => {
    expect(onDays(['05', '08', '04', '06'])).toBe(true);
  });

  test('so is the last day of months of different lengths, and a month whose statement is missing', () => {
    const months = ['2026-01', '2026-02', '2026-03', '2026-04'];
    const lastDays = months.map((month, i) => charge('Sub', month, 250, { day: ['31', '28', '31', '30'][i] }));
    expect(findRecurringCharges(lastDays, '2026-05-15')).toHaveLength(1);
    expect(findRecurringCharges(monthly('Sub', ['2026-01', '2026-03', '2026-04'], 250), '2026-05-15')).toHaveLength(1);
  });
});

describe('installments', () => {
  test('the same purchase date on several statements is a purchase in installments, not a subscription', () => {
    expect(names(monthly('Appliances', AUG_TO_NOV, 149.9, { bought: '2026-08-15' }), everyStatement())).toEqual([]);
  });

  test('so is a charge for something bought long before the statement, when only the last payments were imported', () => {
    const payments = [charge('Sofa', '2026-09', 210, { bought: '2025-11-20' }), charge('Sofa', '2026-10', 210, { bought: '2025-11-20' }), charge('Sofa', '2026-11', 210, { bought: '2025-11-21' })];
    expect(names(payments, everyStatement())).toEqual([]);
  });

  test('a purchase late in the previous month is still an ordinary charge', () => {
    const late = AUG_TO_NOV.map((month) => charge('Cloud', month, 30, { bought: `${addMonths(month, -1)}-28` }));
    expect(names(late, everyStatement())).toEqual(['Cloud']);
  });

  test('a subscription at a merchant that also sold something in installments is still found', () => {
    expect(names(monthly('Gym', AUG_TO_NOV, 249), monthly('Gym', AUG_TO_NOV, 80, { bought: '2026-08-01' }), everyStatement())).toEqual(['Gym']);
  });
});

describe('still active or cancelled', () => {
  test('a statement that was not imported yet does not count against it', () => {
    // Today is in December and November is the last statement.
    expect(names(monthly('Netflix', AUG_TO_NOV, 54.9), everyStatement())).toEqual(['Netflix']);
  });

  test('nor does an open statement, exported before its charge date', () => {
    const openDecember = charge('Super', '2026-12', 300, { source: MAX });
    expect(names(monthly('ChatGPT', AUG_TO_NOV, 72, { source: MAX }), everyStatement(MAX), [openDecember])).toEqual(['ChatGPT']);
  });

  test('missing from the latest statement of its card, it is gone', () => {
    expect(names(monthly('Disney', ['2026-07', '2026-08', '2026-09', '2026-10'], 39.9), everyStatement(ISRACARD, ['2026-07', ...AUG_TO_NOV]))).toEqual([]);
  });

  test('it goes away with its card: after three full months without any charge the card is not in use', () => {
    const until = (months) => names(monthly('Netflix', months, 54.9), everyStatement(ISRACARD, months));
    expect(until(['2026-07', '2026-08', '2026-09'])).toEqual(['Netflix']);
    expect(until(['2026-06', '2026-07', '2026-08'])).toEqual([]);
  });

  test('a newer statement of another card does not matter', () => {
    const isracardToOctober = ['2026-07', '2026-08', '2026-09', '2026-10'];
    expect(names(monthly('Netflix', isracardToOctober, 54.9), everyStatement(ISRACARD, isracardToOctober), everyStatement(MAX))).toEqual(['Netflix']);
  });

  test('a statement that was never imported does not break the row', () => {
    const withoutSeptember = ['2026-07', '2026-08', '2026-10', '2026-11'];
    expect(names(monthly('Netflix', withoutSeptember, 54.9), everyStatement(ISRACARD, withoutSeptember))).toEqual(['Netflix']);
  });

  test('moving one transaction to another month does not look like a new statement', () => {
    const moved = { ...charge('Super', '2026-11', 99), date: '2027-03-31' };
    expect(names(monthly('Netflix', AUG_TO_NOV, 54.9), everyStatement(), [moved])).toEqual(['Netflix']);
  });
});

describe('fixed costs apart from subscriptions', () => {
  const isFixedCost = (merchant, category) => find(monthly(merchant, AUG_TO_NOV, 180, { category }))[0].isFixedCost;

  test('rent, utility bills, insurance and loans are fixed costs, by category or by merchant', () => {
    expect(isFixedCost('Owner', 'שכר דירה')).toBe(true);
    expect(isFixedCost('בנק', 'משכנתא')).toBe(true);
    expect(isFixedCost('חברת החשמל לישראל', '')).toBe(true);
    expect(isFixedCost('עיריית תל אביב', 'ארנונה')).toBe(true);
    expect(isFixedCost('Some company', 'חשבונות')).toBe(true);
    expect(isFixedCost('Some company', 'ביטוח')).toBe(true);
    expect(isFixedCost('בנק', 'החזר הלוואה')).toBe(true);
  });

  test('everything else could be cancelled, also a shop that only sounds like a utility', () => {
    expect(isFixedCost('NETFLIX.COM', 'מנויים דיגיטליים')).toBe(false);
    expect(isFixedCost('פרטנר תקשורת', 'תקשורת')).toBe(false);
    expect(isFixedCost('הולמס פלייס', '')).toBe(false);
    expect(isFixedCost('מחסני חשמל', 'חשמל ואלקטרוניקה')).toBe(false);
  });
});

describe('manual entries', () => {
  const rent = (dates, extra = () => ({})) => dates.map((date) => manual('שכר דירה', date, 5200, extra(date)));
  const SEP_TO_NOV = ['2026-09-01', '2026-10-01', '2026-11-01'];

  test('go by their category, whatever the description says each month', () => {
    const [found] = find(rent(SEP_TO_NOV, (date) => ({ description: `rent ${date}` })));
    expect(found).toMatchObject({ name: 'שכר דירה', source: null, agorot: 520000, months: 3, isFixedCost: true });
  });

  test('one that was not entered yet this month is still there; one that skipped the last month is gone', () => {
    expect(names(rent(SEP_TO_NOV))).toEqual(['שכר דירה']);
    expect(names(rent([...SEP_TO_NOV, '2026-12-01']))).toEqual(['שכר דירה']);
    expect(names(rent(['2026-08-01', '2026-09-01', '2026-10-01']))).toEqual([]);
  });
});
