import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TransactionsPage from './TransactionsPage';
import useTransactions, { commitTransactions, loadMerchantCategoryMap } from '../hooks/useTransactions';
import { parseMaxSheet } from '../lib/statementParsers';
import { getAuth } from 'firebase/auth';
import * as XLSX from 'xlsx';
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
jest.mock('xlsx', () => ({
  read: jest.fn(() => ({ SheetNames: ['s1'], Sheets: { s1: {} } })),
  utils: { sheet_to_json: jest.fn(() => [['h'], ['row']]) },
}));
jest.mock('../lib/statementParsers', () => ({ parseIsracardSheet: jest.fn(), parseMaxSheet: jest.fn() }));
jest.mock('firebase/auth', () => ({ getAuth: jest.fn(() => ({ currentUser: { uid: 'u1' } })) }));
jest.mock('../hooks/useTransactions', () => ({
  __esModule: true,
  default: jest.fn(),
  loadMerchantCategoryMap: jest.fn(),
  commitTransactions: jest.fn(),
}));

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

  test('no results says so, and clearing returns to the month', async () => {
    await renderPage();
    await setInput(document.getElementById('search-text'), 'zzz');
    expect(names()).toEqual([]);
    expect(document.body.textContent).toContain('לא נמצאו תוצאות');
    await click(buttonWith('ניקוי הסינון'));
    expect(names()).toEqual(['Shufersal', 'Unknown']);
    expect(document.getElementById('search-text').value).toBe('');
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

// A file whose first bytes are the zip signature, like a real .xlsx.
const xlsxFile = (name = 'max.xlsx') => new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0])], name);
async function pickFile(input, file) {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
}

describe('import result', () => {
  const parsedRows = (n) => Array.from({ length: n }, (_, i) => ({
    rowIndex: i,
    transaction: { date: '2025-03-05', merchant: `m${i}`, amount: 1, source: 'max' },
  }));
  const alerts = () => [...document.body.querySelectorAll('[role=alert]')].map((n) => n.textContent).join('|');
  const statuses = () => [...document.body.querySelectorAll('[role=status]')].map((n) => n.textContent).join('|');

  async function runImport({ parsed, commit }) {
    parseMaxSheet.mockImplementation((json, { onWarn }) => {
      parsed.warnings?.forEach((code) => onWarn(code, {}));
      return parsed.rows;
    });
    commitTransactions.mockImplementation(commit);
    await importMaxFile();
  }

  async function importMaxFile() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
    await click(buttonWith('ייבוא קובץ'));
    await click(buttonWith('Max'));
    const input = document.body.querySelector('input[type=file]');
    await pickFile(input, xlsxFile());
    await click(buttonExact('ייבוא'));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  }

  // CRA resets mock implementations before every test, so they are set up here.
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    getAuth.mockReturnValue({ currentUser: { uid: 'u1' } });
    XLSX.read.mockReturnValue({ SheetNames: ['s1'], Sheets: { s1: {} } });
    XLSX.utils.sheet_to_json.mockReturnValue([['h'], ['row']]);
  });

  test('a clean import reports the rows written and keeps the dialog open', async () => {
    await runImport({ parsed: { rows: parsedRows(3) }, commit: async (pending) => pending.length });
    expect(statuses()).toContain('3 פעולות יובאו');
    expect(buttonWith('סגור')).toBeTruthy();
    expect(alerts()).toBe('');
  });

  test('a Max import is written with the categories the user saved for its merchants', async () => {
    // The real parser and the real sheet layout: columns 0 date, 1 merchant, 2 category, 5 amount, 9 charge date.
    const row = (merchant) => ['2025-03-02', merchant, 'card category', '', '', 5, '', '', '', '2025-04-10'];
    XLSX.utils.sheet_to_json.mockReturnValue([['h'], ['h'], ['h'], ['h'], row('Shop'), row('Other')]);
    parseMaxSheet.mockImplementation(jest.requireActual('../lib/statementParsers').parseMaxSheet);
    loadMerchantCategoryMap.mockResolvedValue(new Map([['shop', 'my category']]));
    const written = [];
    commitTransactions.mockImplementation(async (pending) => { written.push(...pending); return pending.length; });

    await importMaxFile();
    expect(written.map(({ data }) => [data.merchant, data.category])).toEqual([
      ['Shop', 'my category'],
      ['Other', 'card category'],
    ]);
  });

  test('skipped rows are counted from the parser warnings', async () => {
    await runImport({
      parsed: { rows: parsedRows(2), warnings: ['invalid-amount', 'invalid-amount', 'max-no-posting-date'] },
      commit: async (pending) => pending.length,
    });
    expect(statuses()).toContain('2 שורות דולגו בגלל סכום לא תקין');
  });

  test('a partial failure reports the failed rows and that re-importing is safe', async () => {
    await runImport({
      parsed: { rows: parsedRows(7) },
      commit: async (pending, onChunkError) => { onChunkError({ rows: 3 }); return pending.length - 3; },
    });
    expect(alerts()).toContain('4 פעולות יובאו');
    expect(alerts()).toContain('3 פעולות לא נכתבו');
    expect(alerts()).toContain('המזהים קבועים');
  });

  test('when nothing is written the import is reported as failed', async () => {
    await runImport({
      parsed: { rows: parsedRows(5) },
      commit: async (pending, onChunkError) => { onChunkError({ rows: 5 }); return 0; },
    });
    expect(alerts()).toContain('לא נכתבה אף פעולה');
  });

  test('a sheet with no data rows is counted as ignored', async () => {
    XLSX.utils.sheet_to_json.mockReturnValue([['only a header']]);
    await runImport({ parsed: { rows: [] }, commit: async () => 0 });
    expect(statuses()).toContain('לא נמצאו פעולות לייבוא');
    expect(statuses()).toContain('1 גיליון ריק דולג');
  });

  test('closing the result and reopening the dialog starts fresh', async () => {
    await runImport({ parsed: { rows: parsedRows(1) }, commit: async (pending) => pending.length });
    await click(buttonWith('סגור'));
    await click(buttonWith('ייבוא קובץ'));
    expect(statuses()).not.toContain('יובא');
    expect(buttonWith('Max')).toBeTruthy();
  });
});

describe('import file problems', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    getAuth.mockReturnValue({ currentUser: { uid: 'u1' } });
    XLSX.read.mockReturnValue({ SheetNames: ['s1'], Sheets: { s1: {} } });
    XLSX.utils.sheet_to_json.mockReturnValue([['h'], ['row']]);
    parseMaxSheet.mockReturnValue([]);
    commitTransactions.mockResolvedValue(0);
  });
  const alerts = () => [...document.body.querySelectorAll('[role=alert]')].map((n) => n.textContent).join('|');

  async function openFileStep() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(<MonthProvider><TransactionsPage /></MonthProvider>); });
    await click(buttonWith('ייבוא קובץ'));
    await click(buttonWith('Max'));
    return document.body.querySelector('input[type=file]');
  }
  const runImport = async () => {
    await click(buttonExact('ייבוא'));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  };

  test('a file over 10 MB is refused before it is read', async () => {
    const input = await openFileStep();
    const big = xlsxFile('big.xlsx');
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 });
    await pickFile(input, big);
    expect(alerts()).toContain('גדול מדי');
    await runImport();
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  test.each([['legacy .xls', 'a.xls'], ['a csv', 'a.csv']])('%s is refused with the type message', async (label, name) => {
    const input = await openFileStep();
    await pickFile(input, xlsxFile(name));
    expect(alerts()).toContain('סוג הקובץ אינו נתמך');
    await runImport();
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  test('a renamed file without the zip signature is refused', async () => {
    const input = await openFileStep();
    await pickFile(input, new File([new Uint8Array([0x4d, 0x5a, 0, 0, 0])], 'a.xlsx'));
    expect(alerts()).toContain('סוג הקובץ אינו נתמך');
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  test('a file that XLSX.read cannot open shows the Hebrew read error and keeps the dialog open', async () => {
    XLSX.read.mockImplementation(() => { throw new Error('corrupt'); });
    const input = await openFileStep();
    await pickFile(input, xlsxFile());
    expect(alerts()).toBe('');
    await runImport();
    expect(alerts()).toContain('לא הצלחנו לקרוא את הקובץ');
    expect(commitTransactions).not.toHaveBeenCalled();
    expect(buttonExact('ייבוא')).toBeTruthy();
    expect(document.body.textContent).not.toContain('הייבוא הסתיים');
  });

  test('a sheet that cannot be converted shows the same error and writes nothing', async () => {
    XLSX.utils.sheet_to_json.mockImplementation(() => { throw new Error('bad sheet'); });
    const input = await openFileStep();
    await pickFile(input, xlsxFile());
    await runImport();
    expect(alerts()).toContain('לא הצלחנו לקרוא את הקובץ');
    expect(commitTransactions).not.toHaveBeenCalled();
  });

  test('a file the browser cannot read shows the read error', async () => {
    const input = await openFileStep();
    await pickFile(input, xlsxFile());
    // Only the full read is made to fail; the signature check already passed.
    const spy = jest.spyOn(FileReader.prototype, 'readAsBinaryString').mockImplementation(function fail() {
      setTimeout(() => this.onerror && this.onerror(new Event('error')), 0);
    });
    await runImport();
    spy.mockRestore();
    expect(alerts()).toContain('לא הצלחנו לקרוא את הקובץ');
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  test('picking a valid file clears the earlier error', async () => {
    const input = await openFileStep();
    await pickFile(input, xlsxFile('a.xls'));
    expect(alerts()).toBeTruthy();
    await pickFile(input, xlsxFile('good.xlsx'));
    expect(alerts()).toBe('');
  });

  test('going back and reopening the dialog clears the error', async () => {
    const input = await openFileStep();
    await pickFile(input, xlsxFile('a.xls'));
    await click(buttonWith('חזור'));
    await click(buttonWith('Max'));
    expect(alerts()).toBe('');
  });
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
