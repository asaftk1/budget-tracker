import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MainLayout from './MainLayout';
import useTransactions from '../hooks/useTransactions';

// Virtual: the installed Jest cannot resolve react-router-dom v7 (it only ships an exports map).
jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  NavLink: ({ to, children, onClick }) => <a href={to} onClick={onClick}>{children}</a>,
}), { virtual: true });
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { email: 'a@b.co' }, signOutUser: jest.fn() }) }));
jest.mock('../hooks/useTransactions', () => ({ __esModule: true, default: jest.fn() }));

let root;

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  useTransactions.mockReturnValue({ transactions: [], categories: [] });
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<MainLayout><input id="field" /><p>page</p></MainLayout>); });
});
// The keyboard listener is on the document, so a tree left mounted would answer in the next test too.
afterEach(() => act(async () => { root.unmount(); }));

const dialogs = () => document.querySelectorAll('[role=dialog]').length;
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const press = (init, target = document.body) => act(async () => {
  target.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', key: 'n', bubbles: true, cancelable: true, ...init }));
});

describe('adding an expense from any page', () => {
  test('the sidebar and the mobile top bar both have a button that opens the dialog', async () => {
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
