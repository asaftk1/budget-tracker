import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MonthStepper from './MonthStepper';
import { MonthProvider, useMonth } from '../contexts/MonthContext';
import { addMonths, currentMonth, formatMonth } from '../lib/months';

let month;
const Probe = () => { month = useMonth().month; return null; };

async function render(props = {}) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<MonthProvider><MonthStepper transactions={[]} {...props} /><Probe /></MonthProvider>); });
}
const button = (label) => document.querySelector(`button[aria-label="${label}"]`);
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const now = currentMonth();
const past = [{ date: `${addMonths(now, -2)}-15` }];

describe('MonthStepper', () => {
  test('starts at this month, written in Hebrew', async () => {
    await render();
    expect(month).toBe(now);
    const select = document.querySelector('select');
    expect(select.selectedOptions[0].textContent).toBe(formatMonth(now));
    expect(document.querySelector(`label[for=${select.id}]`)).not.toBeNull();
  });

  test('steps back and forward one month at a time, within the months there are', async () => {
    await render({ transactions: past });
    expect(button('החודש הבא').disabled).toBe(true);
    await click(button('החודש הקודם'));
    expect(month).toBe(addMonths(now, -1));
    await click(button('החודש הקודם'));
    expect(month).toBe(addMonths(now, -2));
    expect(button('החודש הקודם').disabled).toBe(true);
    await click(button('החודש הבא'));
    expect(month).toBe(addMonths(now, -1));
  });

  test('any month with transactions can be picked directly', async () => {
    await render({ transactions: past });
    const select = document.querySelector('select');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, addMonths(now, -2));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(month).toBe(addMonths(now, -2));
  });

  test('can be switched off as a whole while a search covers every month', async () => {
    await render({ transactions: past, disabled: true });
    for (const el of document.querySelectorAll('button, select')) expect(el.disabled).toBe(true);
  });
});
