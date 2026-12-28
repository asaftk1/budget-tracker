import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MainLayout from './MainLayout';
import { ToastProvider, useToast } from '../components/ui/toast';
import useTransactions from '../hooks/useTransactions';

const mockNavigate = jest.fn();
const mockSignOut = jest.fn();
let mockLocation;
// Virtual: the installed Jest cannot resolve react-router-dom v7 (it only ships an exports map).
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => mockLocation,
  useNavigationType: () => 'POP',
  // A click on a real link would make jsdom complain that it cannot navigate.
  NavLink: ({ to, children, onClick }) => <a href={to} onClick={(event) => { event.preventDefault(); onClick?.(event); }}>{children}</a>,
}), { virtual: true });
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { email: 'a@b.co' }, signOutUser: mockSignOut }) }));
jest.mock('../hooks/useTransactions', () => ({ __esModule: true, default: jest.fn() }));

let root;
let showToast;
const Page = () => { showToast = useToast(); return <><input id="field" /><p>page</p></>; };
const render = (pathname) => act(async () => {
  mockLocation = { pathname, key: pathname };
  root.render(<ToastProvider><MainLayout><Page /></MainLayout></ToastProvider>);
});

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  window.scrollTo = jest.fn();
  useTransactions.mockReturnValue({ transactions: [], categories: [] });
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await render('/dashboard');
});
// The keyboard listener is on the document, so a tree left mounted would answer in the next test too.
afterEach(() => act(async () => { root.unmount(); }));

const dialogs = () => document.querySelectorAll('[role=dialog]').length;
const click = (el) => act(async () => { el.click(); });
const press = (init, target = document.body) => act(async () => {
  target.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', key: 'n', bubbles: true, cancelable: true, ...init }));
});

describe('adding an expense from any page', () => {
  test('the sidebar and the bottom bar on phones both have a button that opens the dialog', async () => {
    const buttons = [...document.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') || b.textContent).includes('הוספת הוצאה'));
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      await click(button);
      expect(dialogs()).toBe(1);
      await click(document.querySelector('[role=dialog] [aria-label="סגור"]'));
      expect(dialogs()).toBe(0);
    }
  });

  test.each([['n', 'English'], ['מ', 'Hebrew']])('the N key opens it (%s, %s layout)', async (key) => {
    await press({ key });
    expect(dialogs()).toBe(1);
  });

  test('N does nothing while typing in a field or together with Ctrl, Cmd or Alt', async () => {
    await press({}, document.getElementById('field'));
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) await press({ [modifier]: true });
    expect(dialogs()).toBe(0);
  });

  test('N does not open a second dialog on top of an open one', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div role="alertdialog"><button id="other">x</button></div>');
    await press({}, document.getElementById('other'));
    expect(dialogs()).toBe(0);
  });
});

describe('the bottom bar on phones', () => {
  const bar = () => document.querySelector('[data-bottom-bar]');
  const names = (parent, selector = 'a, button') => [...parent.querySelectorAll(selector)].map((el) => el.getAttribute('aria-label') || el.textContent);
  const more = () => [...bar().querySelectorAll('button')].find((b) => b.textContent === 'עוד');
  const sheet = () => document.querySelector('[role=dialog]');

  test('has the everyday pages, adding an expense in the middle, and the rest behind "more"', () => {
    expect(names(bar())).toEqual(['בית', 'פעולות', 'הוספת הוצאה', 'ניתוח', 'עוד']);
  });

  test('"more" opens a sheet with the other pages and the account; choosing a page closes it', async () => {
    await click(more());
    expect(names(sheet(), 'a')).toEqual(['קטגוריות']);
    expect(sheet().textContent).toContain('a@b.co');
    await click(sheet().querySelector('a'));
    expect(sheet()).toBeNull();
  });

  test('signing out from the sheet goes to the login page', async () => {
    await click(more());
    await click([...sheet().querySelectorAll('button')].find((b) => b.textContent.includes('התנתקות')));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });

  test('signing out first does what an undo message is still holding back, but does not wait for it for ever', async () => {
    const order = [];
    mockSignOut.mockImplementation(async () => { order.push('signed out'); });
    const signOut = () => click([...document.querySelectorAll('aside button')].find((b) => b.textContent.includes('התנתקות')));
    await act(async () => { showToast({ message: 'Deleted', actionLabel: 'Undo', onAction: jest.fn(), onTimeout: async () => { order.push('deleted'); } }); });
    await signOut();
    expect(order).toEqual(['deleted', 'signed out']);

    jest.useFakeTimers();
    await act(async () => { showToast({ message: 'Deleted', actionLabel: 'Undo', onAction: jest.fn(), onTimeout: () => new Promise(() => {}) }); });
    await signOut();
    expect(order).toHaveLength(2);
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(order).toHaveLength(3);
    jest.useRealTimers();
  });

  test('"more" is the current item on a page that is only found behind it', async () => {
    expect(more().getAttribute('aria-current')).toBeNull();
    await render('/categories');
    expect(more().getAttribute('aria-current')).toBe('true');
  });
});

test('the first stop of the Tab key skips the navigation and goes to the content', async () => {
  const skip = document.querySelector('a, button');
  expect(skip.textContent).toBe('דילוג לתוכן');
  await click(skip);
  expect(document.activeElement).toBe(document.querySelector('main'));
});

test('the theme can be chosen in the sidebar', async () => {
  const dark = [...document.querySelectorAll('[aria-label="מצב תצוגה"] label')].find((label) => label.textContent === 'כהה');
  await click(dark.querySelector('input'));
  expect(dark.querySelector('input').checked).toBe(true);
  expect(document.documentElement.dataset.theme).toBe('dark');
});
