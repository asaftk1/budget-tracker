import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ExpenseBreakdown from './ExpenseBreakdown';
import { CHART_COLORS } from '../constants';

let mockSlices;
let mockPieProps;
let mockFills;
// jsdom drops a colour that is made of a CSS variable, so the chart colours are plain ones here.
jest.mock('../constants', () => ({
  ...jest.requireActual('../constants'),
  CHART_COLORS: { palette: ['#000001', '#000002', '#000003', '#000004', '#000005', '#000006'], other: '#888888', grid: '#eeeeee' },
}));
jest.mock('recharts', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  const Pie = ({ data, children, ...props }) => { mockSlices = data; mockPieProps = props; mockFills = []; return <div>{children}</div>; };
  const Cell = ({ fill }) => { mockFills.push(fill); return null; };
  return new Proxy({}, { get: (target, name) => ({ Pie, Cell }[name] ?? Passthrough) });
});

const colors = new Map([['rent', '#111111'], ['food', '#222222']]);
async function render(props) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockSlices = undefined;
  const container = document.createElement('div');
  await act(async () => { createRoot(container).render(<ExpenseBreakdown colors={colors} {...props} />); });
  return container;
}
const rows = (c) => [...c.querySelectorAll('li')].map((li) => li.textContent.replace(/[‎‏]/g, '').replace(/ /g, ' '));
const barWidths = (c) => [...c.querySelectorAll('li [style*="width"]')].map((b) => b.style.width);

test('every category is listed with its full name, amount and share, however many there are', async () => {
  const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`category number ${i}`, 100 * (20 - i)]));
  const c = await render({ expensesByCategory: { rent: 100000, ...many }, total: 121000 });
  expect(rows(c)).toHaveLength(21);
  expect(rows(c)[0]).toBe('rent1,000 ₪ · 83%');
  expect(c.querySelector('li .truncate')).toBeNull();
});

test('a category wears its own colour in the ring, in the list and on its bar; those without one share a grey slice', async () => {
  const c = await render({ expensesByCategory: { gifts: 5000, Food: 3000, books: 1000, rent: 1000 }, total: 10000 });
  expect(mockSlices.map(({ name, value }) => [name, value])).toEqual([['Food', 3000], ['rent', 1000], ['כל השאר', 6000]]);
  expect(mockFills).toEqual(['#222222', '#111111', CHART_COLORS.other]);
  const painted = [...c.querySelectorAll('li')].map((li) => new Set([...li.querySelectorAll('[style*="background"]')].map((e) => e.style.backgroundColor)));
  expect(painted.map((set) => set.size)).toEqual([1, 1, 1, 1]);
  expect([...painted[1]][0]).toBe('rgb(34, 34, 34)');
});

test('nothing moves by itself', async () => {
  await render({ expensesByCategory: { rent: 1 }, total: 1 });
  expect(mockPieProps.isAnimationActive).toBe(false);
});

describe('with refunds', () => {
  test('a category in credit gets no slice, no bar and no percentage, and the other shares add up to 100', async () => {
    const c = await render({ expensesByCategory: { rent: 7500, food: 2500, gadgets: -4000 }, total: 6000 });
    expect(mockSlices.map((s) => s.name)).toEqual(['rent', 'food']);
    expect(barWidths(c)).toEqual(['75%', '25%']);
    const credited = rows(c).find((text) => text.includes('gadgets'));
    expect(credited).toContain('זיכוי');
    expect(credited).toContain('+40 ₪');
    expect(credited).not.toContain('%');
  });

  test('when everything is in credit there is no chart at all', async () => {
    const c = await render({ expensesByCategory: { gadgets: -4000 }, total: -4000 });
    expect(mockSlices).toBeUndefined();
    expect(barWidths(c)).toEqual([]);
    expect(rows(c)).toHaveLength(1);
  });
});
