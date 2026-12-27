import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Dashboard from './Dashboard';
import { useData } from '../contexts/DataContext';
import { MonthProvider } from '../contexts/MonthContext';
import { addMonths } from '../lib/months';
import { SOURCE, TYPE } from '../constants';

jest.mock('../firebase', () => ({ db: {} }));
jest.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: { uid: 'u1' } }) }));
jest.mock('firebase/firestore', () => ({}));
jest.mock('../contexts/DataContext', () => ({ useData: jest.fn() }));
// Virtual: the installed Jest cannot resolve react-router-dom v7 (it only ships an exports map).
jest.mock('react-router-dom', () => ({
  Link: ({ to, state, children, ...props }) => <a href={to} data-state={JSON.stringify(state)} {...props}>{children}</a>,
}), { virtual: true });

const NOW = '2026-12-27';
let id = 0;
const tx = (date, shekels, extra) => { id += 1; return { id: `t${id}`, type: TYPE.EXPENSE, category: 'food', date, amountAgorot: Math.round(shekels * 100), ...extra }; };
const earn = (date, shekels) => tx(date, shekels, { type: TYPE.INCOME, category: 'pay' });
const onCard = (month, shekels, extra) => tx(`${month}-28`, shekels, {
  source: SOURCE.MAX, merchant: 'Shop', originalDate: `${month}-07`, chargeDate: `${addMonths(month, 1)}-10`, ...extra,
});

let root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  jest.useFakeTimers();
  jest.setSystemTime(new Date(`${NOW}T10:00:00`));
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  jest.useRealTimers();
});

async function render(transactions) {
  useData.mockReturnValue({ transactions, categories: [], categoryDocs: [], loading: false, error: null, getTransactions: () => transactions, setHidden: jest.fn() });
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<MonthProvider><Dashboard /></MonthProvider>); });
}
const plain = (el) => el.textContent.replace(/[‎‏]/g, '').replace(/ /g, ' ');
const summary = () => plain(document.querySelector('[data-summary]'));
const bar = () => document.querySelector('[data-summary] [role=img] > *');
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const button = (text) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent).includes(text));
const card = (title) => [...document.querySelectorAll('h2, h3')].find((h) => h.textContent.includes(title)).closest('[class*="rounded-card"]');

describe('the month at a glance', () => {
  test('how much was spent, out of what, how much is left and where in the month we are', async () => {
    await render([earn('2026-12-10', 1000), tx('2026-12-03', 250), tx('2026-11-03', 9999)]);
    expect(summary()).toContain('250 ₪');
    expect(summary()).toContain('מתוך הכנסות של 1,000 ₪');
    expect(summary()).toContain('נשארו 750 ₪');
    expect(summary()).toContain('יום 27 מתוך 31');
    expect(summary()).not.toContain('חלקי');
    expect(bar().style.width).toBe('25%');
  });

  test('without income there is no "left", and income can be added right there', async () => {
    await render([tx('2026-12-03', 250)]);
    expect(summary()).toContain('250 ₪');
    expect(summary()).not.toContain('נשאר');
    expect(summary()).not.toContain('-');
    expect(bar()).toBeNull();
    await click(button('הוספת הכנסה'));
    expect(document.querySelector('[role=dialog] h2').textContent).toBe('הכנסה חדשה');
    expect(document.querySelector('[name=date]').value).toBe(NOW);
  });

  test('income added for an earlier month gets a date in that month', async () => {
    await render([tx('2026-11-03', 250), tx('2026-12-01', 1)]);
    await click(button('החודש הקודם'));
    await click(button('הוספת הכנסה'));
    expect(document.querySelector('[name=date]').value).toBe('2026-11-30');
  });

  test('spending above the income says so in words, and the bar stays inside its track', async () => {
    await render([earn('2026-12-10', 100), tx('2026-12-03', 250)]);
    expect(summary()).toContain('חריגה של 150 ₪');
    expect(summary()).not.toContain('נשארו');
    expect(bar().style.width).toBe('100%');
  });

  test('refunds above the spending are not shown as a negative spending or a broken bar', async () => {
    await render([earn('2026-11-10', 1000), onCard('2026-11', 499, { type: TYPE.INCOME })]);
    await click(button('החודש הקודם'));
    expect(summary()).toContain('הזיכויים גדולים מההוצאות');
    expect(summary()).toContain('499 ₪');
    expect(summary()).not.toMatch(/[-−]499/);
    expect(bar().style.width).toBe('0%');
  });
});

describe('a month that lacks a card statement', () => {
  test('the numbers themselves are marked as partial, with what is missing', async () => {
    await render([earn('2026-12-10', 1000), tx('2026-12-03', 250), onCard('2026-11', 80)]);
    expect(summary()).toMatch(/לפחות\s*250 ₪\s*חלקי/);
    expect(summary()).toContain('נשארו עד 750 ₪');
    expect(summary()).toContain('דף Max לדצמבר 2026 עוד לא יובא');
  });

  test('a file from before the charge date is partial too', async () => {
    await render([onCard('2026-12', 80)]);
    expect(summary()).toContain('חלקי');
    expect(summary()).toContain('דף Max לדצמבר 2026 יובא לפני מועד החיוב');
  });

  test('the average is a neutral reference, never a comparison', async () => {
    await render([onCard('2026-09', 100), onCard('2026-10', 200), onCard('2026-11', 600), tx('2026-12-03', 5)]);
    expect(summary()).toContain('ממוצע 3 החודשים המלאים הקודמים: 300 ₪');
    for (const word of ['פחות', 'יותר', '%']) expect(summary().replace('לפחות', '')).not.toContain(word);
  });
});

describe('what the money went on', () => {
  const rows = () => [...card('על מה הוצאתי').querySelectorAll('li')];

  test('categories are ranked, with a share, and link to their transactions', async () => {
    await render([tx('2026-12-03', 25), tx('2026-12-04', 75, { category: 'rent' })]);
    expect(rows().map(plain)).toEqual([expect.stringMatching(/rent.*75 ₪.*75%/), expect.stringMatching(/food.*25 ₪.*25%/)]);
    const link = rows()[0].querySelector('a');
    expect(link.getAttribute('href')).toBe('/transactions');
    expect(link.dataset.state).toBe('{"category":"rent"}');
  });

  test('a category in credit has no bar and no share', async () => {
    await render([onCard('2026-11', 100), onCard('2026-11', 499, { type: TYPE.INCOME, category: 'gadgets' })]);
    await click(button('החודש הקודם'));
    const credited = rows().find((li) => li.textContent.includes('gadgets'));
    expect(plain(credited)).toContain('זיכוי נטו +499 ₪');
    expect(plain(credited)).not.toContain('%');
    expect(credited.querySelector('[style]')).toBeNull();
  });

  test('beyond six categories the rest are summed up in one line', async () => {
    await render(Array.from({ length: 9 }, (_, i) => tx('2026-12-03', 100 - i, { category: `c${i}` })));
    expect(rows()).toHaveLength(7);
    expect(plain(rows()[6])).toContain('עוד 3 קטגוריות');
    expect(plain(rows()[6])).toContain('279 ₪');
  });
});

describe('the rest of the screen', () => {
  test('recent transactions are the latest purchases of the month, not the statement date', async () => {
    await render([tx('2026-12-03', 1, { description: 'early' }), tx('2026-12-20', 1, { description: 'late' }), onCard('2026-12', 1, { merchant: 'card' })]);
    const names = [...card('פעולות אחרונות').querySelectorAll('li')].map((li) => li.querySelector('bdi').textContent);
    expect(names).toEqual(['late', 'card', 'early']);
    expect(plain(card('פעולות אחרונות'))).toContain('7 בדצמ׳');
  });

  test('a month in the chart can be chosen; a partial one says so and a month in credit has no bar', async () => {
    await render([onCard('2026-10', 200), onCard('2026-11', 50, { type: TYPE.INCOME }), tx('2026-12-01', 5)]);
    const month = (name) => [...card('הוצאות לפי חודש').querySelectorAll('button')].find((b) => b.getAttribute('aria-label').includes(name));
    expect(month('דצמבר').getAttribute('aria-pressed')).toBe('true');
    expect(month('דצמבר').getAttribute('aria-label')).toContain('חלקי');
    expect(month('נובמבר').getAttribute('aria-label')).toContain('זיכוי נטו');
    expect(month('נובמבר').querySelector('[style]').style.height).toBe('0%');
    expect(month('אוקטובר').querySelector('[style]').style.height).toBe('100%');
    await click(month('אוקטובר'));
    expect(summary()).toContain('200 ₪');
    expect(month('אוקטובר').getAttribute('aria-pressed')).toBe('true');
  });

  test('subscriptions are back, and all-time totals are gone', async () => {
    const months = ['2026-09', '2026-10', '2026-11'];
    await render(months.map((m) => onCard(m, 54.9, { merchant: 'Netflix' })));
    expect(plain(card('חיובים שחוזרים כל חודש'))).toContain('Netflix');
    expect(document.body.textContent).not.toContain('יתרה נוכחית');
  });

  test('with no transactions at all, both ways to start are one tap away', async () => {
    await render([]);
    expect(document.querySelector('[role=status]').textContent).toContain('אין עדיין פעולות');
    await click(button('ייבוא קובץ אשראי'));
    expect(document.querySelector('[role=dialog]').textContent).toContain('ייבוא קובץ');
  });
});
