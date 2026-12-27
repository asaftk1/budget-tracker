import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MonthlyTotals from './MonthlyTotals';

const plain = (el) => el.textContent.replace(/[‎‏]/g, '').replace(/ /g, ' ');
async function render(months) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  await act(async () => { createRoot(container).render(<MonthlyTotals months={months} />); });
  return container;
}
const month = (name, income, spent, partial = false) => ({ month: name, income: income * 100, spent: spent * 100, partial });
const widths = (c) => [...c.querySelectorAll('[style*="width"]')].map((b) => b.style.width);

test('every bar has its name and amount in writing, on one scale', async () => {
  const c = await render([month('2026-12', 2000, 500), month('2026-11', 0, 1000)]);
  expect([...c.querySelectorAll('li')].map(plain)).toEqual([
    'דצמבר 2026הכנסות2,000 ₪הוצאות500 ₪',
    'נובמבר 2026הכנסות0 ₪הוצאות1,000 ₪',
  ]);
  expect(widths(c)).toEqual(['100%', '25%', '0%', '50%']);
});

test('a partial month says so, and one in credit has no bar', async () => {
  const c = await render([month('2026-12', 100, -40, true)]);
  expect(plain(c)).toContain('חלקי');
  expect(plain(c)).toContain('+40 ₪');
  expect(widths(c)).toEqual(['100%', '0%']);
});

test('at most twelve months, and it says that there are more', async () => {
  const months = Array.from({ length: 15 }, (_, i) => month(`2025-${String((i % 12) + 1).padStart(2, '0')}`, 1, 1)).map((m, i) => ({ ...m, month: `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}` }));
  const c = await render(months);
  expect(c.querySelectorAll('li')).toHaveLength(12);
  expect(plain(c)).toContain('12 החודשים האחרונים');
});
