import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TransactionRow from './TransactionRow';
import { SOURCE, TYPE, UNCATEGORIZED } from '../constants';

const plain = (s) => s.replace(/[‎‏]/g, '').replace(/ /g, ' ');

beforeEach(() => { global.IS_REACT_ACT_ENVIRONMENT = true; document.body.innerHTML = ''; });

const imported = {
  id: 't1', merchant: 'Shop A', category: 'food', amountAgorot: 1250, type: TYPE.EXPENSE,
  source: SOURCE.MAX, date: '2026-11-30', originalDate: '2026-11-03',
};
const salary = { id: 't2', category: 'pay', amountAgorot: 100000, type: TYPE.INCOME, date: '2026-11-10' };

const VARIANTS = ['card', 'table'];
const wrap = { card: (row) => <ul>{row}</ul>, table: (row) => <table><tbody>{row}</tbody></table> };

async function render(variant, tx, handlers = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const row = <TransactionRow tx={tx} variant={variant} year="2026" onEdit={jest.fn()} onDelete={jest.fn()} {...handlers} />;
  await act(async () => { createRoot(container).render(wrap[variant](row)); });
  return container;
}
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const text = (c) => plain(c.textContent);

describe.each(VARIANTS)('TransactionRow, %s', (variant) => {
  test('shows the merchant, the category, the day it was bought and the card', async () => {
    const c = await render(variant, imported);
    for (const part of ['Shop A', 'food', '3 בנוב׳', 'Max']) expect(text(c)).toContain(part);
    expect(text(c)).not.toContain('2026');
  });

  test('a name that mixes Hebrew and English reads from the right, a plain English one from the left', async () => {
    const mixed = await render(variant, { ...imported, merchant: 'IKEA ראשון לציון' });
    expect(mixed.querySelector('bdi').getAttribute('dir')).toBe('rtl');
    const english = await render(variant, imported);
    expect(english.querySelector('bdi').getAttribute('dir')).toBe('ltr');
  });

  test('an entry named by its category says it once', async () => {
    const c = await render(variant, salary);
    expect(text(c).split('pay')).toHaveLength(2);
  });

  test('an installment bought in another year shows that year', async () => {
    const c = await render(variant, { ...imported, originalDate: '2025-11-20' });
    expect(text(c)).toContain('20 בנוב׳ 2025');
  });

  test('without a purchase date the date of the transaction is shown', async () => {
    const c = await render(variant, { ...imported, originalDate: null });
    expect(text(c)).toContain('30 בנוב׳');
  });

  test('the sign tells an expense from income without relying on colour', async () => {
    const expense = await render(variant, imported);
    expect(text(expense)).toContain('−12.50 ₪');
    expect(expense.querySelector('.text-income')).toBeNull();
    expect(expense.querySelector('.text-expense')).not.toBeNull();
    const income = await render(variant, salary);
    expect(text(income)).toContain('+1,000.00 ₪');
    expect(plain(income.querySelector('.text-income').textContent)).toBe('+1,000.00 ₪');
  });

  test('a credit from a card is labelled as a refund and is not green like income', async () => {
    const c = await render(variant, { ...imported, type: TYPE.INCOME });
    expect(text(c)).toContain('זיכוי');
    expect(text(c)).toContain('+12.50 ₪');
    expect(c.querySelector('.text-income, .text-expense')).toBeNull();
  });

  test('a manual entry is named by its description, or by its category when it has none', async () => {
    expect(text(await render(variant, { ...salary, description: 'Bonus' }))).toContain('Bonus');
    const unnamed = text(await render(variant, salary));
    expect(unnamed).toContain('pay');
    expect(unnamed).not.toContain('ללא שם');
  });

  test('a missing category is named as in the filter and the charts, and choosing one opens the form', async () => {
    const onEdit = jest.fn();
    const tx = { ...imported, category: '' };
    const c = await render(variant, tx, { onEdit });
    expect(text(c)).toContain(UNCATEGORIZED);
    await click([...c.querySelectorAll('button')].find((b) => b.textContent.includes(UNCATEGORIZED)));
    expect(onEdit).toHaveBeenCalledWith(tx);
  });

  test('legacy documents without amountAgorot show their old amount', async () => {
    const c = await render(variant, { ...imported, amountAgorot: undefined, amount: 12.299999999999999 });
    expect(text(c)).toContain('12.30 ₪');
  });

  test('every button has an accessible name', async () => {
    const c = await render(variant, { ...imported, category: '' });
    for (const b of c.querySelectorAll('button')) expect((b.getAttribute('aria-label') || b.textContent).trim().length).toBeGreaterThan(1);
  });
});

describe('the card variant', () => {
  test('the whole row is one button that opens the transaction', async () => {
    const onEdit = jest.fn();
    const c = await render('card', imported, { onEdit });
    const buttons = c.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    await click(buttons[0]);
    expect(onEdit).toHaveBeenCalledWith(imported);
  });
});

describe('the table variant', () => {
  const byLabel = (c, label) => [...c.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.includes(label));

  test('edit and delete say which transaction they act on, and call back with it', async () => {
    const [onEdit, onDelete] = [jest.fn(), jest.fn()];
    const c = await render('table', imported, { onEdit, onDelete });
    expect(byLabel(c, 'עריכת').getAttribute('aria-label')).toContain('Shop A');
    await click(byLabel(c, 'עריכת'));
    await click(byLabel(c, 'מחיקת'));
    expect(onEdit).toHaveBeenCalledWith(imported);
    expect(onDelete).toHaveBeenCalledWith(imported);
  });

  // A list of three, in which a delete takes the row away at once, like in the app.
  async function renderList() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    function List() {
      const [rows, setRows] = React.useState([imported, { ...imported, id: 't2', merchant: 'Shop B' }, { ...imported, id: 't3', merchant: 'Shop C' }]);
      const remove = (tx) => setRows((list) => list.filter(({ id }) => id !== tx.id));
      return <table><tbody>{rows.map((tx) => <TransactionRow key={tx.id} tx={tx} variant="table" year="2026" onEdit={jest.fn()} onDelete={remove} />)}</tbody></table>;
    }
    await act(async () => { createRoot(container).render(<List />); });
    return container;
  }
  // Each test starts long after the one before it.
  let now = 0;
  beforeEach(() => { now += 60000; jest.spyOn(Date, 'now').mockImplementation(() => now); });
  afterEach(() => { Date.now.mockRestore(); });

  test('deleting with the keyboard keeps the place: focus moves to the next row, or the previous one at the end', async () => {
    const container = await renderList();
    await click(byLabel(container, 'מחיקת Shop B'));
    expect(document.activeElement.getAttribute('aria-label')).toContain('Shop C');
    now += 1000;
    await click(byLabel(container, 'מחיקת Shop C'));
    expect(document.activeElement.getAttribute('aria-label')).toContain('Shop A');
  });

  test('the second press of a double click does not delete the row that took the place', async () => {
    const container = await renderList();
    const left = () => container.querySelectorAll('tr').length;
    await click(byLabel(container, 'מחיקת Shop A'));
    now += 200;
    await click(byLabel(container, 'מחיקת Shop B'));
    expect(left()).toBe(2);
    now += 400;
    await click(byLabel(container, 'מחיקת Shop B'));
    expect(left()).toBe(1);
  });

  test('a key that is held down does not go on deleting', async () => {
    const container = await renderList();
    const press = (repeat) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true });
      byLabel(container, 'מחיקת Shop B').dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press(false)).toBe(false);
    expect(press(true)).toBe(true);
  });
});
