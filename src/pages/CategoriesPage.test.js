import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CategoriesPage from './CategoriesPage';
import * as fs from 'firebase/firestore';
import { DataProvider } from '../contexts/DataContext';
import { SOURCE, TYPE, UNCATEGORIZED } from '../constants';

let existing; // the saved categories
let transactions;

jest.mock('../firebase', () => ({ db: {} }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1', emailVerified: true } }) }));
// The page uses currentUser as an effect dependency, so it must be the same object on every call
// (the real SDK guarantees that).
jest.mock('firebase/auth', () => {
  const auth = { currentUser: { uid: 'u1' } };
  return { getAuth: () => auth };
});
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  where: jest.fn(),
  query: jest.fn(),
  onSnapshot: jest.fn(),
  getDocs: jest.fn(),
  addDoc: jest.fn(),
  deleteDoc: jest.fn(),
  doc: jest.fn(),
}));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  existing = [{ id: 'c1', name: 'Food' }, { id: 'c2', name: 'Travel' }];
  transactions = [];
  fs.collection.mockImplementation((db, name) => ({ __col: name }));
  fs.query.mockImplementation((c) => ({ __col: c.__col }));
  fs.onSnapshot.mockImplementation((q, options, cb) => {
    const rows = q.__col === 'transactions' ? transactions : existing;
    cb({ docs: rows.map(({ id, ...data }) => ({ id, data: () => ({ ...data, uid: 'u1' }) })), metadata: { fromCache: false } });
    return () => {};
  });
  fs.getDocs.mockImplementation(async () => ({
    docs: existing.map((d) => ({ id: d.id, data: () => ({ name: d.name, uid: 'u1' }) })),
  }));
  fs.addDoc.mockResolvedValue({ id: 'new' });
  window.alert = jest.fn(); // must stay unused: errors are shown inline
});

async function renderPage() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<DataProvider><CategoriesPage /></DataProvider>); });
}
const typeAndAdd = async (value) => {
  const input = document.body.querySelector('input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await pressAdd();
};
const pressAdd = () => act(async () => { document.querySelector('form button').click(); });
const click = (el) => act(async () => { el.click(); });

describe('what is listed', () => {
  const tx = (type, category, shekels, source) => ({ id: `${category}${shekels}`, type, category, amountAgorot: shekels * 100, source, date: '2026-04-03' });
  const plain = (el) => el.textContent.replace(/[\u200e\u200f]/g, '').replace(/\u00a0/g, ' ');
  // [[name, details], ...] of a group, by its heading.
  const group = (title) => {
    const heading = [...document.querySelectorAll('h2')].find((h) => h.textContent === title);
    return heading && [...heading.closest('[class*="rounded-card"]').querySelectorAll('li')].map(plain);
  };

  beforeEach(() => {
    transactions = [
      tx(TYPE.EXPENSE, 'Food', 100), tx(TYPE.EXPENSE, 'food', 50), tx(TYPE.INCOME, 'Food', 20, SOURCE.MAX),
      tx(TYPE.EXPENSE, 'From a statement', 300, SOURCE.MAX), tx(TYPE.EXPENSE, '', 7, SOURCE.ISRACARD),
      tx(TYPE.INCOME, 'Pay', 9000),
    ];
  });

  test('every category in use with its total, saved or not; spending and income apart', async () => {
    await renderPage();
    expect(group('הוצאות')).toEqual([
      'From a statementפעולה אחת300 ₪',
      'Food3 פעולות130 ₪',
      `${UNCATEGORIZED}פעולה אחת7 ₪`,
    ]);
    expect(group('הכנסות')).toEqual(['Payפעולה אחת9,000 ₪']);
  });

  test('saved categories without transactions come apart, and only they can be deleted', async () => {
    await renderPage();
    expect(group('בלי פעולות')).toEqual(['Travel']);
    expect([...document.querySelectorAll('[aria-label^="מחיקת"]')].map((b) => b.getAttribute('aria-label'))).toEqual(['מחיקת הקטגוריה Travel']);
  });

  test('a category that refunds brought below zero says so', async () => {
    transactions = [tx(TYPE.INCOME, 'Gadgets', 40, SOURCE.MAX)];
    await renderPage();
    expect(group('הוצאות')).toEqual(['Gadgetsפעולה אחתזיכוי נטו +40 ₪']);
  });

  test('a group with nothing in it is not there', async () => {
    transactions = [];
    existing = [];
    await renderPage();
    expect(document.querySelector('h2')).toBeNull();
  });
});

describe('adding', () => {
  test('Enter in the field adds, once, however often it is pressed before the server answers', async () => {
    let finish;
    fs.addDoc.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await renderPage();
    await typeAndAdd('Brand New');
    await act(async () => { document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(fs.addDoc).toHaveBeenCalledTimes(1);
    await act(async () => { finish({ id: 'new' }); });
    expect(document.querySelector('input').value).toBe('');
  });
});

describe('CategoriesPage uniqueness', () => {
  test.each([['food'], ['FOOD'], ['  Food  '], ['tRaVeL']])('refuses %p because it already exists in another case', async (value) => {
    await renderPage();
    await typeAndAdd(value);
    expect(window.alert).not.toHaveBeenCalled();
    expect(document.body.querySelector('[role=alert]').textContent).toContain('כבר קיימת');
    expect(fs.addDoc).not.toHaveBeenCalled();
  });

  test('adds a genuinely new category with a cleaned name', async () => {
    await renderPage();
    await typeAndAdd('  Brand   New ');
    expect(window.alert).not.toHaveBeenCalled();
    expect(fs.addDoc).toHaveBeenCalledWith({ __col: 'categories' }, { name: 'Brand New', uid: 'u1' });
  });

  test('a blank name is ignored', async () => {
    await renderPage();
    await typeAndAdd('   ');
    expect(fs.getDocs).not.toHaveBeenCalled();
    expect(fs.addDoc).not.toHaveBeenCalled();
  });

  test('the list still shows every stored category, including existing duplicates', async () => {
    existing = [{ id: 'c1', name: 'Food' }, { id: 'c2', name: 'food' }];
    await renderPage();
    expect(document.body.querySelectorAll('li')).toHaveLength(2);
  });
});

describe('CategoriesPage failed writes', () => {
  const input = () => document.body.querySelector('input');
  const alertText = () => document.body.querySelector('[role=alert]')?.textContent;

  test('a failed add shows a Hebrew error and keeps the typed name', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fs.addDoc.mockRejectedValue(new Error('offline'));
    await renderPage();
    await typeAndAdd('Brand New');
    expect(alertText()).toContain('הוספת הקטגוריה נכשלה');
    expect(input().value).toBe('Brand New');
    expect(window.alert).not.toHaveBeenCalled();
  });

  test('a failed duplicate check also shows an error instead of throwing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fs.getDocs.mockRejectedValue(new Error('offline'));
    await renderPage();
    await typeAndAdd('Brand New');
    expect(alertText()).toContain('הוספת הקטגוריה נכשלה');
    expect(fs.addDoc).not.toHaveBeenCalled();
  });

  test('a failed delete shows a Hebrew error', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fs.deleteDoc.mockRejectedValue(new Error('offline'));
    await renderPage();
    await click(document.querySelector('[aria-label^="מחיקת"]'));
    await click(document.querySelector('[role=alertdialog] .confirm'));
    expect(alertText()).toContain('מחיקת הקטגוריה נכשלה');
  });

  test('a successful add clears any earlier error and the field', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fs.addDoc.mockRejectedValueOnce(new Error('offline'));
    await renderPage();
    await typeAndAdd('Brand New');
    expect(alertText()).toBeTruthy();
    await pressAdd();
    expect(alertText()).toBeUndefined();
    expect(input().value).toBe('');
  });
});
