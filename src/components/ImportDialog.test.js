import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import * as XLSX from 'xlsx';
import ImportDialog from './ImportDialog';
import { ToastProvider } from './ui/toast';
import { commitTransactions, loadMerchantCategoryMap } from '../hooks/useTransactions';
import { useData } from '../contexts/DataContext';
import { getAuth } from 'firebase/auth';
import { FIXTURES } from '../lib/__fixtures__/xlsxFixtures';

// The spreadsheet reader and the parsers are the real ones; only Firebase is replaced.
jest.mock('firebase/auth', () => ({ getAuth: jest.fn() }));
jest.mock('../contexts/DataContext', () => ({ useData: jest.fn() }));
jest.mock('../hooks/useTransactions', () => ({ commitTransactions: jest.fn(), loadMerchantCategoryMap: jest.fn() }));

const bytes = (binary) => Uint8Array.from(binary, (c) => c.charCodeAt(0));
const file = (name, fixture) => new File([bytes(FIXTURES[fixture] ?? fixture)], name);
const maxFile = () => file('max-march.xlsx', 'max: several sheets, an empty one and one with only a header'); // 2 rows
const isracardFile = () => file('isracard.xlsx', 'isracard: header block, two-digit years, amounts as text and numbers'); // 3 rows
const PK = 'PK\x03\x04';

let root;
let saved; // the transactions that are already in the list

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  saved = [];
  getAuth.mockReturnValue({ currentUser: { uid: 'u1' } });
  useData.mockReturnValue({ getTransactions: () => saved });
  loadMerchantCategoryMap.mockResolvedValue(new Map());
  commitTransactions.mockImplementation(async (pending) => pending.length);
  root = createRoot(document.getElementById('root'));
  await show(true);
});
afterEach(() => act(async () => { root.unmount(); }));

let onOpenChange;
const show = (open) => {
  onOpenChange = jest.fn();
  return act(async () => { root.render(<ToastProvider><ImportDialog open={open} onOpenChange={onOpenChange} /></ToastProvider>); });
};
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });
const dialog = () => document.querySelector('[role=dialog]');
const buttons = () => [...dialog().querySelectorAll('button')];
const button = (text) => buttons().find((b) => b.textContent.trim() === text);
const click = (el) => act(async () => { el.click(); });
const chooseCard = (name) => click([...dialog().querySelectorAll('label')].find((l) => l.textContent === name).querySelector('input'));
const fileInput = () => dialog().querySelector('input[type=file]');
async function chooseFile(chosen) {
  Object.defineProperty(fileInput(), 'files', { value: chosen ? [chosen] : [], configurable: true });
  await act(async () => { fileInput().dispatchEvent(new Event('change', { bubbles: true })); });
  await settle();
}
const importNow = async () => { await click(button('ייבוא')); await settle(); };
const alertText = () => dialog().querySelector('[role=alert]')?.textContent ?? '';
const status = () => dialog().querySelector('[role=status]').textContent;

describe('choosing the card and the file', () => {
  test('importing waits for both, and both stay on the screen', async () => {
    expect(button('ייבוא').disabled).toBe(true);
    await chooseCard('Max');
    expect(button('ייבוא').disabled).toBe(true);
    await chooseFile(maxFile());
    expect(button('ייבוא').disabled).toBe(false);
    expect(dialog().textContent).toContain('max-march.xlsx');
    expect(dialog().querySelector('input[type=radio]:checked').closest('label').textContent).toBe('Max');
  });

  test.each([
    ['a file over 10 MB', () => { const big = maxFile(); Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 }); return big; }, 'גדול מדי'],
    ['the old .xls format', () => file('a.xls', PK), 'xlsx'],
    ['a csv', () => file('a.csv', 'a,b'), 'xlsx'],
    ['something else that was renamed', () => file('a.xlsx', 'a,b,c'), 'xlsx'],
  ])('%s is refused at once, with the reason', async (name, make, reason) => {
    await chooseCard('Max');
    await chooseFile(make());
    expect(alertText()).toContain(reason);
    expect(button('ייבוא').disabled).toBe(true);
  });

  test('a good file clears the error; closing the file window without a choice keeps the file', async () => {
    await chooseCard('Max');
    await chooseFile(file('a.csv', 'a,b'));
    await chooseFile(maxFile());
    expect(alertText()).toBe('');
    await chooseFile(null);
    expect(dialog().textContent).toContain('max-march.xlsx');
    expect(button('ייבוא').disabled).toBe(false);
  });
});

describe('importing', () => {
  const start = async (chosen = maxFile()) => {
    await chooseCard('Max');
    await chooseFile(chosen);
    await importNow();
  };

  test('writes the rows of the file with the categories the user saved for their merchants', async () => {
    loadMerchantCategoryMap.mockResolvedValue(new Map([['two', 'mine']]));
    await start();
    const [pending] = commitTransactions.mock.calls[0];
    expect(pending.map(({ data }) => [data.merchant, data.category, data.uid])).toEqual([['One', 'c', 'u1'], ['Two', 'mine', 'u1']]);
    expect(status()).toContain('2 פעולות יובאו למרץ 2025, אפריל 2025');
    expect(alertText()).toBe('');
  });

  test('until it is over everything is locked, and it says what it is doing', async () => {
    let finish;
    commitTransactions.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await start();
    expect(status()).toContain('שומר 2 פעולות');
    expect(button('מייבא…').disabled).toBe(true);
    expect(fileInput().matches(':disabled')).toBe(true);
    await click(button('מייבא…'));
    expect(commitTransactions).toHaveBeenCalledTimes(1);
    await act(async () => { finish(2); });
    expect(status()).toContain('2 פעולות יובאו');
  });

  test('when the server does not answer for long, it says why', async () => {
    const timers = jest.spyOn(window, 'setTimeout');
    commitTransactions.mockReturnValue(new Promise(() => {}));
    await start();
    const [slow] = timers.mock.calls.filter(([, ms]) => ms === 8000).pop();
    timers.mockRestore();
    await act(async () => { slow(); });
    expect(status()).toContain('עדיין אין תשובה מהשרת');
  });

  test('closing the dialog meanwhile does not lose the result', async () => {
    let finish;
    commitTransactions.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await start();
    await show(false);
    expect(dialog()).toBeNull();
    await act(async () => { finish(2); });
    expect(document.querySelector('[role=status]').textContent).toContain('2 פעולות יובאו');
  });

  test('importing the same file again writes nothing, so what was edited stays', async () => {
    commitTransactions.mockImplementation(async (pending) => {
      saved = pending.map(({ id, data }) => ({ id, ...data, amount: 1, amountAgorot: 100 })); // edited later
      return pending.length;
    });
    await start();
    await show(false);
    await show(true);
    await start();
    expect(commitTransactions).toHaveBeenCalledTimes(1);
    expect(status()).toContain('כל 2 הפעולות שבקובץ כבר שמורות');
    expect(alertText()).toBe('');
  });

  test('only the rows that are not saved yet are written, also when the saved ones have moved', async () => {
    await start();
    const [[one, two]] = commitTransactions.mock.calls[0];
    saved = [{ ...one.data, id: 'from-another-place-in-the-file' }];
    await show(false);
    await show(true);
    await start();
    expect(commitTransactions.mock.calls[1][0]).toEqual([two]);
    expect(status()).toContain('1 פעולה יובאה לאפריל 2025');
    expect(status()).toContain('כבר הייתה שמורה ונשארה כמו שהיא');
  });

  // A Max statement: four header rows, then the merchant, the amount and the charge date in their columns.
  const maxRows = (...rows) => {
    const lines = rows.map(([merchant, amount]) => ['2026-11-05', merchant, '', '', '', amount, '', '', '', '2026-12-10']);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['a'], ['b'], ['c'], ['d'], ...lines]), 'S');
    return file('max.xlsx', XLSX.write(book, { type: 'binary', bookType: 'xlsx' }));
  };

  test('rows with an unusable amount are counted; a charge of nothing is left out without a word', async () => {
    await start(maxRows(['Shop', 5], ['Huge', 20000000], ['Waived card fee', 0]));
    expect(status()).toContain('1 פעולה יובאה');
    expect(status()).toContain('1 שורה דולגה');
  });

  test('a statement with only a charge of nothing is not taken for a wrong file', async () => {
    await start(maxRows(['Waived card fee', 0]));
    expect(alertText()).toBe('');
    expect(status()).toContain('לא נמצאו פעולות לייבוא');
  });

  test('goes on to the merchants without a category, when there are any', async () => {
    const onCategorize = jest.fn();
    await start();
    expect(button('סיווג 2 בתי עסק')).toBeUndefined();
    await act(async () => { root.render(<ToastProvider><ImportDialog open onOpenChange={onOpenChange} uncategorized={2} onCategorize={onCategorize} /></ToastProvider>); });
    await click(button('סיווג 2 בתי עסק'));
    expect(onCategorize).toHaveBeenCalledTimes(1);
  });
});

describe('when something fails', () => {
  test('part of the rows: it says how many, and the same file can be tried again', async () => {
    commitTransactions.mockResolvedValueOnce(1);
    await chooseCard('Max');
    await chooseFile(maxFile());
    await importNow();
    expect(alertText()).toContain('1 פעולה יובאה');
    expect(alertText()).toContain('1 לא נשמרה');
    await click(button('ניסיון נוסף'));
    expect(dialog().textContent).toContain('max-march.xlsx');
    await importNow();
    expect(status()).toContain('2 פעולות יובאו');
  });

  test('all of them', async () => {
    commitTransactions.mockResolvedValue(0);
    await chooseCard('Max');
    await chooseFile(maxFile());
    await importNow();
    expect(alertText()).toContain('הייבוא נכשל');
  });

  test('the statement of the other card: it names both cards, and changing the card is enough', async () => {
    await chooseCard('Max');
    await chooseFile(isracardFile());
    await importNow();
    expect(alertText()).toMatch(/Max.*ישראכרט/);
    expect(commitTransactions).not.toHaveBeenCalled();
    await chooseCard('ישראכרט');
    expect(alertText()).toBe('');
    await importNow();
    expect(status()).toContain('3 פעולות יובאו');
  });

  test('a spreadsheet that is not a statement', async () => {
    await chooseCard('ישראכרט');
    await chooseFile(file('list.xlsx', 'isracard: missing and invalid header cells'));
    await importNow();
    expect(alertText()).toContain('לא מצאנו בקובץ פעולות של ישראכרט');
    expect(commitTransactions).not.toHaveBeenCalled();
  });

  test('a damaged file, or one the browser cannot read any more', async () => {
    await chooseCard('Max');
    await chooseFile(file('broken.xlsx', `${PK} not a zip archive`));
    await importNow();
    expect(alertText()).toContain('לא הצלחנו לקרוא את הקובץ');
    expect(dialog().textContent).toContain('broken.xlsx');

    await chooseFile(maxFile());
    const read = jest.spyOn(FileReader.prototype, 'readAsBinaryString').mockImplementation(function fail() {
      setTimeout(() => this.onerror(new Event('error')), 0);
    });
    await importNow();
    read.mockRestore();
    expect(alertText()).toContain('לא הצלחנו לקרוא את הקובץ');
    expect(commitTransactions).not.toHaveBeenCalled();
  });

  test('without a connection nothing is imported: the categories the user corrected are not known', async () => {
    loadMerchantCategoryMap.mockRejectedValue(new Error('unavailable'));
    await chooseCard('Max');
    await chooseFile(maxFile());
    await importNow();
    expect(alertText()).toContain('אין חיבור לשרת');
    expect(commitTransactions).not.toHaveBeenCalled();
    expect(button('ייבוא').disabled).toBe(false);
  });

  test.each([['are still loading', { loading: true }], ['could not be loaded', { error: 'failed' }]])('nothing is imported while the saved transactions %s', async (name, state) => {
    useData.mockReturnValue({ getTransactions: () => [], ...state });
    await show(true);
    await chooseCard('Max');
    await chooseFile(maxFile());
    await importNow();
    expect(alertText()).toContain('עדיין לא נטענו');
    expect(commitTransactions).not.toHaveBeenCalled();
  });

  test('nobody is signed in any more', async () => {
    getAuth.mockReturnValue({ currentUser: null });
    await chooseCard('Max');
    await chooseFile(maxFile());
    await importNow();
    expect(alertText()).toContain('להתחבר');
    expect(commitTransactions).not.toHaveBeenCalled();
  });
});

test('the result is closed with its button, and the dialog starts over the next time', async () => {
  await chooseCard('Max');
  await chooseFile(maxFile());
  await importNow();
  await click(button('סגור'));
  expect(onOpenChange).toHaveBeenCalledWith(false);
  await show(false);
  await show(true);
  expect(button('ייבוא').disabled).toBe(true);
  expect(dialog().textContent).not.toContain('max-march.xlsx');
});
