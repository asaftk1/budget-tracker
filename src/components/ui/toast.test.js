import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider, useToast } from './toast';

let showToast;
const Probe = () => { showToast = useToast(); return null; };

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  jest.useFakeTimers();
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<ToastProvider><Probe /></ToastProvider>); });
});
afterEach(() => { jest.useRealTimers(); });

const region = () => document.querySelector('[role=status]');
const show = (toast) => act(async () => { showToast(toast); });
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const wait = (ms) => act(async () => { jest.advanceTimersByTime(ms); });

describe('toasts', () => {
  test('the status region is there before any message, so screen readers announce the first one', async () => {
    expect(region()).not.toBeNull();
    expect(region().textContent).toBe('');
    await show({ message: 'Saved' });
    expect(region().textContent).toBe('Saved');
  });

  test('a message goes away by itself after six seconds', async () => {
    await show({ message: 'Saved' });
    await wait(5900);
    expect(region().textContent).toBe('Saved');
    await wait(200);
    expect(region().textContent).toBe('');
  });

  test('the action runs once and closes its own message only', async () => {
    const undo = jest.fn();
    await show({ message: 'First', actionLabel: 'Undo', onAction: undo });
    await show({ message: 'Second' });
    await click(document.querySelector('[role=status] button'));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(region().textContent).toBe('Second');
  });

  test('messages shown one after the other each keep their full time', async () => {
    await show({ message: 'First' });
    await wait(3000);
    await show({ message: 'Second' });
    await wait(3100);
    expect(region().textContent).toBe('Second');
  });
});
