import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TransactionsPage from './TransactionsPage';
import useTransactions from '../hooks/useTransactions';
import { MonthProvider } from '../contexts/MonthContext';
import { addMonths, currentMonth, formatMonth } from '../lib/months';
import { sortByPurchaseDay } from '../lib/transactions';
import { TYPE, UNCATEGORIZED } from '../constants';

// A spy around the real function. (CRA resets mock implementations before each test, so the real
// one is put back in beforeEach.)
jest.mock('../lib/transactions', () => ({
  ...jest.requireActual('../lib/transactions'),
  sortByPurchaseDay: jest.fn(),
}));
// Virtual: the installed Jest cannot resolve react-router-dom v7 (it only ships an exports map).
let mockLinkState;
jest.mock('react-router-dom', () => ({ useLocation: () => ({ state: mockLinkState }) }), { virtual: true });
jest.mock('firebase/auth', () => ({ getAuth: jest.fn() }));
jest.mock('../contexts/DataContext', () => ({ useData: () => ({ getTransactions: () => [] }) }));
jest.mock('../hooks/useTransactions', () => ({ __esModule: true, default: jest.fn() }));

let hook;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  hook = {
    transactions: [],
    categories: ['food'],
    saveTransaction: jest.fn().mockResolvedValue(true),
    deleteTransaction: jest.fn(),
  };
  mockLinkState = null;
  useTransactions.mockReturnValue(hook);
  sortByPurchaseDay.mockImplementation(jest.requireActual('../lib/transactions').sortByPurchaseDay);
});

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const buttonWith = (text) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes(text));
const buttonExact = (text) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const setInput = (el, value) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});

const today = new Date().toISOString().slice(0, 10);
async function renderPage() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
}
async function openEditForm(tx = { id: 't1', date: today, type: 'expense', category: 'food', amountAgorot: 1250 }) {
  hook.transactions = [tx];
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
  await click(document.body.querySelector('[aria-label^="עריכת"]'));
  return tx;
}
const amountInput = () => document.body.querySelector('input[name=amount]');

// The form itself (validation, failed saves, undo) is tested in TransactionDialog.test.js.
describe('editing', () => {
  test('the edit button opens the form on that transaction, and saving updates it', async () => {
    const tx = await openEditForm();
    expect(amountInput().value).toBe('12.50');
    await setInput(amountInput(), '13');
    await act(async () => {
      document.body.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();
    expect(hook.saveTransaction.mock.calls[0][0]).toMatchObject({ formData: { amount: '13' }, editTransaction: tx });
    expect(document.body.querySelector('form')).toBeNull();
  });
});

describe('deleting', () => {
  test('hands the transaction to the undoable delete at once, without asking first', async () => {
    const tx = { id: 't1', date: today, type: TYPE.EXPENSE, category: 'food', amountAgorot: 100 };
    hook.transactions = [tx];
    await renderPage();
    await click(document.body.querySelector('[aria-label^="מחיקת"]'));
    expect(hook.deleteTransaction).toHaveBeenCalledWith(tx);
    expect(document.body.querySelector('[role=alertdialog]')).toBeNull();
  });
});

describe('the list of a month', () => {
  const inMonth = (id, originalDate, extra) => ({ id, merchant: id, type: TYPE.EXPENSE, category: 'food', amountAgorot: 10000, source: 'max', date: `${currentMonth()}-28`, originalDate, ...extra });
  const names = () => [...document.body.querySelectorAll('tbody tr td:nth-child(2)')].map((td) => td.textContent);
  const text = () => document.body.textContent.replace(/\u00a0/g, ' ');

  test('is ordered by the day of purchase, oldest first', async () => {
    const day = (d) => `${currentMonth()}-${d}`;
    hook.transactions = [inMonth('late', day('20')), inMonth('early', day('03')), inMonth('installment', '2020-01-05')];
    await renderPage();
    expect(names()).toEqual(['installment', 'early', 'late']);
    expect(text()).toContain('5 בינו׳ 2020');
  });

  test('sums up what is shown in whole shekels, with refunds taken off the spending', async () => {
    hook.transactions = [
      inMonth('a', null), inMonth('b', null, { type: TYPE.INCOME, amountAgorot: 4000 }),
      { id: 'pay', date: today, type: TYPE.INCOME, category: 'pay', amountAgorot: 900000 },
    ];
    await renderPage();
    expect(text()).toContain('3 פעולות · הוצאות 60 ₪ · הכנסות 9,000 ₪');
  });

  test('changes with the month', async () => {
    const before = addMonths(currentMonth(), -1);
    hook.transactions = [inMonth('now', null), { ...inMonth('then', null), date: `${before}-15` }];
    await renderPage();
    expect(names()).toEqual(['now']);
    await click(document.body.querySelector('[aria-label="החודש הקודם"]'));
    expect(names()).toEqual(['then']);
  });
});

describe('search and filters', () => {
  const lastYear = addMonths(currentMonth(), -12);
  const rows = () => [
    { id: 't1', date: today, type: TYPE.EXPENSE, category: 'food', merchant: 'Shufersal', amountAgorot: 100 },
    { id: 't2', date: `${lastYear}-10`, type: TYPE.EXPENSE, category: 'fun', merchant: 'Netflix', amountAgorot: 200 },
    { id: 't3', date: `${lastYear}-12`, type: TYPE.EXPENSE, category: 'food', merchant: 'Cafe', amountAgorot: 300 },
    { id: 't4', date: today, type: TYPE.EXPENSE, merchant: 'Unknown', amountAgorot: 400 },
  ];
  const names = () => [...document.body.querySelectorAll('tbody tr td:nth-child(2)')].map((td) => td.textContent);
  const status = () => [...document.body.querySelectorAll('[role=status]')].map((n) => n.textContent).join('');
  const chips = () => [...document.body.querySelectorAll('[role=radiogroup] label')].map((l) => l.textContent);
  const chip = (name) => [...document.body.querySelectorAll('[role=radiogroup] label')].find((l) => l.textContent === name).querySelector('input');
  const monthPicker = () => document.getElementById('selected-month');
  beforeEach(() => { hook.transactions = rows(); });

  test('without a search it shows the chosen month only', async () => {
    await renderPage();
    expect(names()).toEqual(['Shufersal', 'Unknown']);
    expect(status()).toBe('');
    expect(monthPicker().disabled).toBe(false);
    expect(buttonWith('ניקוי הסינון')).toBeUndefined();
  });

  test('the search field is on the page; typing looks through every month, newest first, and says so', async () => {
    await renderPage();
    await setInput(document.getElementById('search-text'), 'f');
    expect(names()).toEqual(['Shufersal', 'Cafe', 'Netflix']);
    expect(status()).toContain('מכל החודשים');
    expect(monthPicker().disabled).toBe(true);
  });

  test('a category filters the chosen month, which can still be changed', async () => {
    await renderPage();
    expect(chips()).toEqual(['הכול', 'food', UNCATEGORIZED]);
    await click(chip('food'));
    expect(names()).toEqual(['Shufersal']);
    expect(status()).toBe('');
    expect(monthPicker().disabled).toBe(false);

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(monthPicker(), lastYear);
      monthPicker().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(names()).toEqual(['Cafe']);
  });

  test('transactions without a category can be found with their own chip', async () => {
    await renderPage();
    await click(chip(UNCATEGORIZED));
    expect(names()).toEqual(['Unknown']);
  });

  test('a chosen category that the month does not have stays on offer, and the empty list explains itself', async () => {
    await renderPage();
    await click(chip('food'));
    await click(document.body.querySelector('[aria-label="החודש הקודם"]'));
    expect(names()).toEqual([]);
    expect(chip('food').checked).toBe(true);
    expect(document.body.textContent).toContain(`אין פעולות בקטגוריה food ב${formatMonth(addMonths(currentMonth(), -1))}`);
  });

  test('a date range covers every month by the day of purchase, and spells the dates out', async () => {
    await renderPage();
    expect(document.getElementById('search-from')).toBeNull();
    await click(buttonWith('טווח תאריכים'));
    await setInput(document.getElementById('search-from'), `${lastYear}-11`);
    await setInput(document.getElementById('search-to'), `${lastYear}-13`);
    expect(names()).toEqual(['Cafe']);
    expect(document.getElementById('search-from-text').textContent).toContain('11 ב');
  });

  test('a long search result is drawn in parts, so typing stays quick; the totals are about all of it, and a month is whole', async () => {
    hook.transactions = Array.from({ length: 103 }, (_, i) => ({ id: `n${i}`, type: TYPE.EXPENSE, date: today, category: 'food', description: `item ${i}`, amountAgorot: 100 }));
    await renderPage();
    const shown = () => document.querySelectorAll('tbody tr').length;
    expect(shown()).toBe(103);
    await setInput(document.getElementById('search-text'), 'item');
    expect(shown()).toBe(100);
    expect(document.body.textContent).toContain('103 פעולות');
    const more = () => [...document.querySelectorAll('button.text-primary')].find((b) => b.textContent.includes('הצגת עוד'));
    expect(more().textContent).toContain('(3)');
    await click(more());
    expect(shown()).toBe(103);
    expect(more()).toBeUndefined();
    // Another search starts from the beginning.
    await setInput(document.getElementById('search-text'), 'item ');
    expect(shown()).toBe(100);
  });

  test('no results says so, and clearing returns to the month', async () => {
    await renderPage();
    await setInput(document.getElementById('search-text'), 'zzz');
    expect(names()).toEqual([]);
    expect(document.body.textContent).toContain('לא נמצאו תוצאות');
    await click(buttonWith('ניקוי הסינון'));
    expect(names()).toEqual(['Shufersal', 'Unknown']);
    expect(document.getElementById('search-text').value).toBe('');
  });

  test('clearing the filters takes its own button away; the focus goes to the content and is not lost', async () => {
    const main = document.createElement('main');
    main.tabIndex = -1;
    document.body.appendChild(main);
    hook.transactions = [{ id: 'a', type: TYPE.EXPENSE, date: today, category: 'food', amountAgorot: 100 }];
    await act(async () => { createRoot(main).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
    await setInput(document.getElementById('search-text'), 'food');
    buttonWith('ניקוי הסינון').focus();
    await click(buttonWith('ניקוי הסינון'));
    expect(document.activeElement.tagName).toBe('MAIN');
  });

  test('a link from the home screen opens the list on its category', async () => {
    mockLinkState = { category: 'food' };
    await renderPage();
    expect(chip('food').checked).toBe(true);
    expect(names()).toEqual(['Shufersal']);
  });
});

test('the browser tab names the page', async () => {
  await renderPage();
  expect(document.title).toBe('פעולות · מעקב תקציב');
});

describe('loading, error and empty states', () => {
  const render = async (data) => {
    Object.assign(hook, data);
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
  };
  const status = () => [...document.body.querySelectorAll('[role=status]')].map((n) => n.textContent).join('|');
  const alerts = () => [...document.body.querySelectorAll('[role=alert]')].map((n) => n.textContent).join('|');
  const thisMonth = new Date().toISOString().slice(0, 10);
  const row = { id: 't1', date: thisMonth, type: 'expense', category: 'food', merchant: 'Shufersal', amountAgorot: 100 };

  test('loading shows a Hebrew status, and the import button stays available', async () => {
    await render({ loading: true });
    expect(status()).toContain('טוען');
    expect(buttonWith('ייבוא קובץ')).toBeTruthy();
  });

  test('no transactions at all: the message comes with both ways to start', async () => {
    await render({});
    expect(status()).toContain('אין עדיין פעולות');
    expect(document.body.textContent).not.toContain('טוען');
    await click(buttonWith('הוספת הוצאה'));
    expect(document.body.querySelector('form')).not.toBeNull();
  });

  test('transactions exist but none in the selected month', async () => {
    await render({ transactions: [{ ...row, date: '2020-01-05' }] });
    expect(document.body.textContent).toContain(`אין פעולות ב${formatMonth(currentMonth())}`);
    expect(status()).not.toContain('אין עדיין פעולות');
  });

  test('an error with no data shows the error and nothing else in the table area', async () => {
    await render({ error: 'טעינת הנתונים נכשלה.' });
    expect(alerts()).toContain('נכשלה');
    expect(document.body.textContent).not.toContain('טוען');
    expect(document.body.textContent).not.toContain('אין עדיין פעולות');
  });

  test('an error after data loaded shows the error and keeps the rows', async () => {
    await render({ transactions: [row], error: 'טעינת הנתונים נכשלה.' });
    expect(alerts()).toContain('נכשלה');
    expect(document.body.textContent).toContain('Shufersal');
  });
});

test('the import button opens the import dialog', async () => {
  await renderPage();
  await click(buttonWith('ייבוא קובץ אשראי'));
  expect(document.querySelector('[role=dialog] input[type=file]')).not.toBeNull();
});

describe('memoised derivations', () => {
  test('typing in the form does not filter and sort the list again', async () => {
    await openEditForm();
    const callsAfterOpen = sortByPurchaseDay.mock.calls.length;
    expect(callsAfterOpen).toBeGreaterThan(0);

    await setInput(amountInput(), '1');
    await setInput(amountInput(), '12');
    await setInput(amountInput(), '12.5');
    expect(sortByPurchaseDay.mock.calls.length).toBe(callsAfterOpen);
  });
});

describe('labels', () => {
  test('the month picker is labelled', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
    expect(document.body.querySelector('label[for=selected-month]')).not.toBeNull();
  });

  test('the search and date fields are labelled', async () => {
    await renderPage();
    await click(buttonWith('טווח תאריכים'));
    for (const id of ['search-text', 'search-from', 'search-to']) {
      expect(document.body.querySelector(`label[for=${id}]`)).not.toBeNull();
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});

describe('merchants without a category', () => {
  test('are offered for quick sorting, which is not there when everything has one', async () => {
    const tx = { id: 'a', merchant: 'Shop', type: TYPE.EXPENSE, category: '', amountAgorot: 100, source: 'isracard', date: today };
    hook.transactions = [tx, { ...tx, id: 'b' }];
    await renderPage();
    expect(document.body.textContent).toContain('לבית עסק אחד אין קטגוריה');
    await click(buttonWith('סיווג מהיר'));
    expect(document.querySelector('[role=dialog]').textContent).toContain('סיווג לפי בית עסק');

    document.body.innerHTML = '';
    hook.transactions = [{ ...tx, category: 'food' }];
    await renderPage();
    expect(buttonWith('סיווג מהיר')).toBeUndefined();
  });
});
