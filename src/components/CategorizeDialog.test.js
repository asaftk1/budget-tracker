import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CategorizeDialog from './CategorizeDialog';
import { ToastProvider } from './ui/toast';
import useTransactions from '../hooks/useTransactions';
import { SAVE_FAILED_MESSAGE, TYPE } from '../constants';

jest.mock('../hooks/useTransactions', () => ({ __esModule: true, default: jest.fn() }));

let hook;
let onOpenChange;
let root;
const tx = (merchant, agorot, category = '') => ({ id: `${merchant}${agorot}`, merchant, category, type: TYPE.EXPENSE, amountAgorot: agorot, source: 'isracard', date: '2026-11-30' });

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  hook = {
    transactions: [tx('Aroma', 100, 'food'), tx('Aroma Haifa', 3000), tx('qzxv', 5000), tx('qzxv', 6000)],
    categories: ['food', 'home'],
    categorizeMerchants: jest.fn().mockResolvedValue(),
  };
  useTransactions.mockImplementation(() => hook);
  onOpenChange = jest.fn();
  root = createRoot(document.getElementById('root'));
});
afterEach(() => act(async () => { root.unmount(); }));

const show = (open = true) => act(async () => { root.render(<ToastProvider><CategorizeDialog open={open} onOpenChange={onOpenChange} /></ToastProvider>); });
const dialog = () => document.querySelector('[role=dialog]');
const rows = () => [...dialog().querySelectorAll('li')];
const save = () => [...dialog().querySelectorAll('button')].find((b) => b.textContent.startsWith('שמירה'));
const click = (el) => act(async () => { el.click(); });
const chip = (row, name) => [...row.querySelectorAll('label')].find((l) => l.textContent === name).querySelector('input');
const type = (row, value) => act(async () => {
  const input = row.querySelector('input[list]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

test('merchants are listed once, the most expensive first, and only a guess is chosen in advance', async () => {
  await show();
  expect(rows().map((row) => row.querySelector('bdi').textContent)).toEqual(['qzxv', 'Aroma Haifa']);
  expect(rows()[0].textContent).toContain('2 פעולות');
  expect(rows()[0].querySelector(':checked')).toBeNull();
  expect(chip(rows()[1], 'food').checked).toBe(true);
  expect(rows()[1].textContent).toContain('הצעה, כמו Aroma');
  expect(hook.categorizeMerchants).not.toHaveBeenCalled();
});

test('saves what was chosen and leaves the rest without a category', async () => {
  await show();
  expect(save().textContent).toBe('שמירה (בית עסק אחד)');
  await click(save());
  expect(hook.categorizeMerchants).toHaveBeenCalledWith([{ merchant: 'Aroma Haifa', category: 'food' }]);
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(document.body.textContent).toContain('נשמרה קטגוריה לבית עסק אחד');
});

test('another category can be typed, also instead of a guess, and an emptied field is not saved', async () => {
  await show();
  await type(rows()[0], 'travel');
  await type(rows()[1], 'home');
  expect(chip(rows()[1], 'food').checked).toBe(false);
  expect(rows()[1].textContent).not.toContain('הצעה');
  await type(rows()[1], 'food'); // on the way to a longer name: the field keeps what is typed
  expect(rows()[1].querySelector('input[list]').value).toBe('food');
  await type(rows()[1], 'food court');
  await type(rows()[0], '');
  await click(save());
  expect(hook.categorizeMerchants).toHaveBeenCalledWith([{ merchant: 'Aroma Haifa', category: 'food court' }]);
});

test('a failed save keeps the choices and says so', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  hook.categorizeMerchants.mockRejectedValueOnce(new Error('offline'));
  await show();
  await type(rows()[0], 'travel');
  await click(save());
  expect(dialog().querySelector('[role=alert]').textContent).toBe(SAVE_FAILED_MESSAGE);
  expect(rows()[0].querySelector('input[list]').value).toBe('travel');
  await click(save());
  expect(hook.categorizeMerchants).toHaveBeenCalledTimes(2);
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('a long list comes in parts, and those that were skipped come last', async () => {
  hook.transactions = Array.from({ length: 12 }, (_, i) => tx(`qzxv${i}`, 10000 - i));
  await show();
  expect(rows()).toHaveLength(10);
  expect(dialog().textContent).toContain('יוצגו עוד 2 בתי עסק');
  for (let i = 1; i < 10; i += 1) await type(rows()[i], 'home'); // the first one is skipped
  await click(save());
  expect(hook.categorizeMerchants.mock.calls[0][0]).toHaveLength(9);
  expect(rows().map((row) => row.querySelector('bdi').textContent)).toEqual(['qzxv10', 'qzxv11', 'qzxv0']);
  expect(onOpenChange).not.toHaveBeenCalled();
});

test('a row stays while it is being saved, although the live list has changed, and closing does not lose the result', async () => {
  let finish;
  hook.categorizeMerchants.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  await show();
  await click(save());
  hook = { ...hook, transactions: [] };
  await show();
  expect(rows()).toHaveLength(2);
  expect(dialog().querySelector('fieldset').disabled).toBe(true);
  await show(false);
  await act(async () => { finish(); });
  expect(document.body.textContent).toContain('נשמרה קטגוריה');
});
