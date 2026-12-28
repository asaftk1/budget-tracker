import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnalyticsPage from './AnalyticsPage';
import { useData } from '../contexts/DataContext';
import { TYPE } from '../constants';

// jsdom drops a colour that is made of a CSS variable, so the chart colours are plain ones here.
jest.mock('../constants', () => ({
  ...jest.requireActual('../constants'),
  CHART_COLORS: { palette: ['#000001', '#000002', '#000003', '#000004', '#000005', '#000006'], other: '#888888', grid: '#eeeeee' },
}));
jest.mock('../contexts/DataContext', () => ({ useData: jest.fn() }));
jest.mock('recharts', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  return new Proxy({}, { get: () => Passthrough });
});

const tx = (type, date, category, shekels) => ({ id: `${date}${category}`, type, date, category, amountAgorot: shekels * 100 });
const list = [
  tx(TYPE.EXPENSE, '2026-12-05', 'food', 100), tx(TYPE.INCOME, '2026-12-01', 'pay', 1000),
  tx(TYPE.EXPENSE, '2026-11-05', 'food', 200), tx(TYPE.EXPENSE, '2026-11-06', 'fuel', 700),
  tx(TYPE.EXPENSE, '2025-01-05', 'food', 4000),
];

let root;
beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-27T10:00:00'));
  document.body.innerHTML = '<div id="root"></div>';
  useData.mockReturnValue({ transactions: list, loading: false, error: null });
  root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(<AnalyticsPage />); });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  jest.useRealTimers();
});

const text = (el = document.body) => el.textContent.replace(/[‎‏]/g, '').replace(/ /g, ' ');
const choose = (name) => act(async () => { [...document.querySelectorAll('[role=radiogroup] label')].find((l) => l.textContent === name).querySelector('input').click(); });
const figure = (name) => text([...document.querySelectorAll('dt')].find((dt) => dt.textContent === name).nextSibling);
const swatch = (name) => [...document.querySelectorAll('li')].find((li) => text(li).startsWith(name)).querySelector('[style*="background"]').style.backgroundColor;
const setDate = (id, value) => act(async () => {
  const input = document.getElementById(id);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

test('starts with six months, and the figures follow the chosen period', async () => {
  expect([figure('הוצאות'), figure('הכנסות'), figure('נשאר')]).toEqual(['1,000 ₪', '1,000 ₪', '0 ₪']);
  await choose('החודש');
  expect([figure('הוצאות'), figure('הכנסות'), figure('נשאר')]).toEqual(['100 ₪', '1,000 ₪', '900 ₪']);
  await choose('הכול');
  expect(figure('הוצאות')).toBe('5,000 ₪');
});

test('spending above the income is an overrun; without income nothing is said about what is left', async () => {
  await choose('הכול');
  expect(figure('חריגה')).toBe('4,000 ₪');
  useData.mockReturnValue({ transactions: [list[2]], loading: false, error: null });
  await act(async () => { root.render(<AnalyticsPage />); });
  expect([...document.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual(['הוצאות', 'הכנסות']);
});

test('a category keeps its colour whatever the period is', async () => {
  const inHalfAYear = swatch('food');
  expect(swatch('fuel')).not.toBe(inHalfAYear);
  for (const period of ['החודש', 'הכול']) {
    await choose(period);
    expect(swatch('food')).toBe(inHalfAYear);
  }
});

test('months are compared only when there is more than one', async () => {
  expect(text()).toContain('הכנסות והוצאות לפי חודש');
  await choose('החודש');
  expect(text()).not.toContain('הכנסות והוצאות לפי חודש');
});

test('totals that lack a card statement say so, also when the whole month is missing', async () => {
  expect(text()).not.toContain('הסכומים חלקיים');
  // Nothing at all is known about November and December.
  const october = { ...tx(TYPE.EXPENSE, '2026-10-31', 'food', 50), source: 'max', chargeDate: '2026-11-10' };
  useData.mockReturnValue({ transactions: [october], loading: false, error: null });
  await act(async () => { root.render(<AnalyticsPage />); });
  expect(text()).toContain('הסכומים חלקיים');
});

test('another range starts from the one that was shown, with labelled dates', async () => {
  await choose('3 חודשים');
  await choose('טווח אחר');
  expect(document.getElementById('analytics-from').value).toBe('2026-10-01');
  expect(document.getElementById('analytics-to').value).toBe('2026-12-31');
  expect(document.querySelector('label[for=analytics-from]')).not.toBeNull();
  expect(document.querySelector('label[for=analytics-to]')).not.toBeNull();
  await setDate('analytics-to', '2026-11-30');
  expect(figure('הוצאות')).toBe('900 ₪');
});

test('a period without anything says so', async () => {
  await choose('טווח אחר');
  await setDate('analytics-from', '2026-12-30');
  expect(text()).toContain('אין פעולות בתקופה הזאת');
  expect(document.querySelector('dl')).toBeNull();
});
