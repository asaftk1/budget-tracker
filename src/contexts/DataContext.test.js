import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import * as fs from 'firebase/firestore';
import { DataProvider, useData, LOAD_ERROR_MESSAGE, OFFLINE_MESSAGE } from './DataContext';

jest.mock('../firebase', () => ({ db: { __db: true } }));
let mockAuthUser;
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mockAuthUser }) }));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  where: jest.fn(),
  query: jest.fn(),
  onSnapshot: jest.fn(),
}));

let listeners; // [{ col, uid, options, next, error, cancelled }]
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  listeners = [];
  mockAuthUser = { uid: 'u1', emailVerified: true };
  fs.collection.mockImplementation((db, name) => ({ __col: name }));
  fs.where.mockImplementation((...args) => ({ __where: args }));
  fs.query.mockImplementation((c, w) => ({ col: c.__col, uid: w.__where[2] }));
  // Listeners stay silent until a test pushes a snapshot or an error.
  fs.onSnapshot.mockImplementation((q, options, next, error) => {
    const l = { col: q.col, uid: q.uid, options, next, error, cancelled: false };
    listeners.push(l);
    return () => { l.cancelled = true; };
  });
});

// What the SDK hands over: an answer of the server, or one from its own memory (fromCache). changes: the documents that
// are different from the snapshot before.
const snap = (rows, { fromCache = false, changes = rows } = {}) => ({
  docs: rows.map(({ id, ...rest }) => ({ id, data: () => rest })), empty: rows.length === 0, metadata: { fromCache }, docChanges: () => changes,
});
const emit = (col, rows, how) => act(async () => listeners.filter((l) => l.col === col && !l.cancelled).forEach((l) => l.next(snap(rows, how))));
const fromMemory = { fromCache: true };
const fail = (col) => act(async () => listeners.filter((l) => l.col === col && !l.cancelled).forEach((l) => l.error(new Error('denied'))));
const live = () => listeners.filter((l) => !l.cancelled).map((l) => l.col).sort();

let latest;
function Probe() {
  latest = useData();
  return null;
}
function Second() {
  useData();
  return null;
}

let tree;
async function mount(children = <Probe />) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  tree = children;
  await act(async () => {
    root = createRoot(container);
    root.render(<DataProvider>{children}</DataProvider>);
  });
}
const rerender = () => act(async () => root.render(<DataProvider>{tree}</DataProvider>));

describe('listeners', () => {
  test('opens exactly one transactions and one categories listener for the signed-in user', async () => {
    await mount();
    expect(listeners.map((l) => [l.col, l.uid]).sort()).toEqual([['categories', 'u1'], ['transactions', 'u1']]);
  });

  test('any number of consumers share those two listeners', async () => {
    await mount(<><Probe /><Second /><Second /></>);
    expect(listeners).toHaveLength(2);
  });

  test('re-rendering does not open new listeners', async () => {
    await mount();
    await rerender();
    await rerender();
    expect(listeners).toHaveLength(2);
  });

  test('sign-out cancels both listeners and clears the data', async () => {
    await mount();
    await emit('transactions', [{ id: 't1', amount: 5 }]);
    await emit('categories', [{ id: 'c1', name: 'food' }]);
    expect(latest.transactions).toHaveLength(1);

    mockAuthUser = null;
    await rerender();
    expect(live()).toEqual([]);
    expect(listeners).toHaveLength(2);
    expect(latest.transactions).toEqual([]);
    expect(latest.categories).toEqual([]);
    expect(latest.loading).toBe(false);
  });

  test('signing in as someone else cancels the old listeners and opens new ones', async () => {
    await mount();
    mockAuthUser = { uid: 'u2', emailVerified: true };
    await rerender();
    expect(live()).toEqual(['categories', 'transactions']);
    expect(listeners.filter((l) => !l.cancelled).every((l) => l.uid === 'u2')).toBe(true);
    expect(listeners.filter((l) => l.cancelled).every((l) => l.uid === 'u1')).toBe(true);
  });

  test('unmount cancels both listeners', async () => {
    await mount();
    expect(live()).toEqual(['categories', 'transactions']);
    await act(async () => root.unmount());
    expect(live()).toEqual([]);
  });

  test('nothing is read for an address that is not verified (the rules refuse it), and it opens once it is', async () => {
    mockAuthUser = { uid: 'u1', emailVerified: false };
    await mount();
    expect(listeners).toHaveLength(0);
    mockAuthUser = { uid: 'u1', emailVerified: true };
    await rerender();
    expect(live()).toEqual(['categories', 'transactions']);
    expect(latest.error).toBeNull();
  });

  test('while auth is pending nothing is opened and the app is loading', async () => {
    mockAuthUser = undefined;
    await mount();
    expect(listeners).toHaveLength(0);
    expect(latest.loading).toBe(true);
  });
});

describe('opened without a connection', () => {
  // Firestore then answers with an empty list from its own memory, which nobody has filled yet.
  const open = async () => {
    await mount();
    await emit('transactions', [], fromMemory);
    await emit('categories', [], fromMemory);
  };

  test('it says so, and does not take the empty answer for "no data"', async () => {
    await open();
    expect(latest).toMatchObject({ error: OFFLINE_MESSAGE, loading: false });
  });

  test('the data replaces the message only when the server has answered about both lists', async () => {
    await open();
    await emit('categories', [{ id: 'c1', name: 'food' }]);
    expect(latest.error).toBe(OFFLINE_MESSAGE);
    await emit('transactions', [{ id: 't1' }]);
    expect(latest).toMatchObject({ error: null, loading: false, transactions: [{ id: 't1' }], categories: ['food'] });
  });

  test('a list that is really empty is known to be, once the server says so', async () => {
    await open();
    await emit('transactions', [{ id: 't1' }]);
    // Imports never save categories, so many users have none.
    await emit('categories', []);
    expect(latest).toMatchObject({ error: null, loading: false, transactions: [{ id: 't1' }], categories: [] });
  });

  test('both listeners ask to be told about that: without new documents nothing is reported otherwise', async () => {
    await mount();
    expect(listeners.map((l) => l.options)).toEqual([{ includeMetadataChanges: true }, { includeMetadataChanges: true }]);
  });

  test('something added meanwhile is not shown as if it were everything', async () => {
    await open();
    await emit('transactions', [{ id: 'new' }], fromMemory);
    await emit('categories', [{ id: 'c1', name: 'food' }], fromMemory);
    expect(latest).toMatchObject({ error: OFFLINE_MESSAGE, transactions: [] });
  });

  test('a user the server knows to have no data is not offline', async () => {
    await mount();
    await emit('transactions', []);
    await emit('categories', []);
    expect(latest).toMatchObject({ error: null, loading: false, transactions: [] });
  });

  test('after loading, deleting the last one without a connection empties the list', async () => {
    await mount();
    await emit('transactions', [{ id: 't1' }]);
    await emit('categories', []);
    await emit('transactions', [], { fromCache: true, changes: [{ id: 't1' }] });
    expect(latest).toMatchObject({ error: null, transactions: [] });
  });

  test('news without any changed document (a write has reached the server) changes nothing', async () => {
    await mount();
    await emit('transactions', [{ id: 't1' }]);
    await emit('categories', []);
    const before = latest;
    await emit('transactions', [{ id: 't1' }], { changes: [] });
    expect(latest).toBe(before);
  });
});

describe('hidden transactions (waiting for the undo time of their delete)', () => {
  const load = async () => {
    await mount();
    await emit('transactions', [{ id: 't1' }, { id: 't2' }]);
    await emit('categories', []);
  };
  const ids = (list) => list.map((tx) => tx.id);

  test('leave the shared list at once and come back when shown again', async () => {
    await load();
    await act(async () => latest.setHidden('t1', true));
    expect(ids(latest.transactions)).toEqual(['t2']);
    // Still there for checks that must not forget them, like whether a category is in use.
    expect(ids(latest.getTransactions())).toEqual(['t1', 't2']);
    await act(async () => latest.setHidden('t1', false));
    expect(ids(latest.transactions)).toEqual(['t1', 't2']);
  });

  test('stay hidden when a live update arrives', async () => {
    await load();
    await act(async () => latest.setHidden('t1', true));
    await emit('transactions', [{ id: 't1' }, { id: 't2' }, { id: 't3' }]);
    expect(ids(latest.transactions)).toEqual(['t2', 't3']);
  });

  test('are forgotten when the user changes', async () => {
    await load();
    await act(async () => latest.setHidden('t1', true));
    mockAuthUser = { uid: 'u2', emailVerified: true };
    await rerender();
    await emit('transactions', [{ id: 't1' }]);
    expect(ids(latest.transactions)).toEqual(['t1']);
  });
});

describe('data, loading and error', () => {
  test('loading lasts until both first snapshots arrive', async () => {
    await mount();
    expect(latest.loading).toBe(true);
    await emit('transactions', [{ id: 't1', amount: 5 }]);
    expect(latest.loading).toBe(true);
    await emit('categories', []);
    expect(latest.loading).toBe(false);
    expect(latest.transactions).toEqual([{ id: 't1', amount: 5 }]);
  });

  test('exposes category names and category documents', async () => {
    await mount();
    await emit('categories', [{ id: 'c1', name: 'food', uid: 'u1' }]);
    expect(latest.categories).toEqual(['food']);
    expect(latest.categoryDocs).toEqual([{ id: 'c1', name: 'food', uid: 'u1' }]);
  });

  test('a listener error ends loading and sets the error, so a page cannot stay loading forever', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await mount();
    expect(latest.loading).toBe(true);
    await fail('transactions');
    expect(latest.loading).toBe(false);
    expect(latest.error).toBe(LOAD_ERROR_MESSAGE);
  });

  test('an error from the categories listener alone also ends loading', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await mount();
    await emit('transactions', []);
    await fail('categories');
    expect(latest.loading).toBe(false);
    expect(latest.error).toBeTruthy();
  });

  test('an error after data has loaded keeps the loaded data', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await mount();
    await emit('transactions', [{ id: 't1', amount: 5 }]);
    await emit('categories', [{ id: 'c1', name: 'food' }]);
    await fail('transactions');
    expect(latest.error).toBe(LOAD_ERROR_MESSAGE);
    expect(latest.transactions).toEqual([{ id: 't1', amount: 5 }]);
    expect(latest.categories).toEqual(['food']);
    expect(latest.loading).toBe(false);
  });

  test('a good snapshot after an error clears it', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await mount();
    await fail('transactions');
    await emit('transactions', [{ id: 't1' }]);
    expect(latest.error).toBeNull();
  });

  test('useData outside the provider fails loudly', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const container = document.createElement('div');
    expect(() => act(() => { createRoot(container).render(<Probe />); })).toThrow(/DataProvider/);
    spy.mockRestore();
  });
});
