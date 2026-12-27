import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ExpenseBreakdown from './ExpenseBreakdown';

let mockSlices;
jest.mock('recharts', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  const Pie = ({ data, children }) => { mockSlices = data; return <div>{children}</div>; };
  return new Proxy({}, { get: (target, name) => (name === 'Pie' ? Pie : Passthrough) });
});

async function render(props) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockSlices = undefined;
  const container = document.createElement('div');
  await act(async () => { createRoot(container).render(<ExpenseBreakdown {...props} />); });
  return container;
}
const rows = (c) => [...c.querySelectorAll('li')].map((li) => li.textContent);
const barWidths = (c) => [...c.querySelectorAll('li [style*="width"]')].map((b) => b.style.width);

describe('ExpenseBreakdown with refunds', () => {
  test('a category in credit gets no slice, no bar and no percentage, and the other shares add up to 100', async () => {
    const c = await render({ expensesByCategory: { rent: 7500, food: 2500, gadgets: -4000 }, total: 6000 });
    expect(mockSlices.map((s) => s.name)).toEqual(['rent', 'food']);
    expect(barWidths(c)).toEqual(['75%', '25%']);
    const credited = rows(c).find((text) => text.includes('gadgets'));
    expect(credited).toContain('זיכוי');
    expect(credited).toContain('+40.00');
    expect(credited).not.toContain('%');
  });

  test('when everything is in credit there is no chart at all', async () => {
    const c = await render({ expensesByCategory: { gadgets: -4000 }, total: -4000 });
    expect(mockSlices).toBeUndefined();
    expect(barWidths(c)).toEqual([]);
    expect(rows(c)).toHaveLength(1);
  });
});
