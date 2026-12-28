import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider, useFinishToasts, useToast } from './toast';

let showToast;
let finishToasts;
const Probe = () => { showToast = useToast(); finishToasts = useFinishToasts(); return null; };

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
    // An open dialog hides everything else on the page from screen readers, except what is marked with this.
    expect(region().getAttribute('aria-live')).toBe('polite');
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

  test('all messages can be ended early: what they held back happens once, and can be waited for', async () => {
    const order = [];
    const slow = () => Promise.resolve().then(() => { order.push('deleted'); });
    await show({ message: 'First', actionLabel: 'Undo', onAction: jest.fn(), onTimeout: slow });
    await show({ message: 'Second' });
    await act(async () => { await finishToasts(); order.push('finished'); });
    expect(order).toEqual(['deleted', 'finished']);
    expect(region().textContent).toBe('');
    await wait(7000);
    expect(order).toHaveLength(2);
  });

  test('what waits for the end of the message happens then, unless the action was pressed first', async () => {
    const [kept, undone] = [jest.fn(), jest.fn()];
    await show({ message: 'First', actionLabel: 'Undo', onAction: jest.fn(), onTimeout: undone });
    await click(document.querySelector('[role=status] button'));
    await show({ message: 'Second', actionLabel: 'Undo', onAction: jest.fn(), onTimeout: kept });
    await wait(6000);
    expect(undone).not.toHaveBeenCalled();
    expect(kept).toHaveBeenCalledTimes(1);
  });

  describe('Ctrl+Z', () => {
    const press = (init, target = document.body) => act(async () => {
      target.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', ctrlKey: true, bubbles: true, cancelable: true, ...init }));
    });

    test('presses the newest action, then the one before it', async () => {
      const calls = [];
      await show({ message: 'First', actionLabel: 'Undo', onAction: () => calls.push('first') });
      await show({ message: 'Second', actionLabel: 'Undo', onAction: () => calls.push('second') });
      await show({ message: 'No action' });
      await press();
      await press({ ctrlKey: false, metaKey: true, key: 'ז' });
      await press();
      expect(calls).toEqual(['second', 'first']);
      expect(region().textContent).toBe('No action');
    });

    test('is left to the browser while typing in a field', async () => {
      const undo = jest.fn();
      await show({ message: 'First', actionLabel: 'Undo', onAction: undo });
      document.body.insertAdjacentHTML('beforeend', '<input id="field">');
      await press({}, document.getElementById('field'));
      await press({ ctrlKey: false });
      expect(undo).not.toHaveBeenCalled();
    });
  });

  test('messages shown one after the other each keep their full time', async () => {
    await show({ message: 'First' });
    await wait(3000);
    await show({ message: 'Second' });
    await wait(3100);
    expect(region().textContent).toBe('Second');
  });
});
