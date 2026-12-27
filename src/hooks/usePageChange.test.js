import React, { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import usePageChange from './usePageChange';

let mockKey;
let mockType;
// Virtual: the installed Jest cannot resolve react-router-dom v7 (it only ships an exports map).
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ key: mockKey }),
  useNavigationType: () => mockType,
}), { virtual: true });

function Layout() {
  const main = useRef(null);
  usePageChange(main);
  return <><a href="/x">link</a><main ref={main} tabIndex={-1} /></>;
}

let root;
let y;
const go = (type, key) => act(async () => {
  [mockType, mockKey] = [type, key];
  root.render(<Layout />);
});
const scroll = (to) => { y = to; window.dispatchEvent(new Event('scroll')); };

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  y = 0;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
  window.scrollTo = jest.fn((x, to) => { y = to; });
  root = createRoot(document.getElementById('root'));
  await go('POP', 'first');
});
afterEach(() => act(async () => { root.unmount(); }));

test('a new page opens at its top, whether it was added to the history or replaced the last entry', async () => {
  for (const type of ['PUSH', 'REPLACE']) {
    scroll(700);
    await go(type, type);
    expect(y).toBe(0);
  }
});

test('back and forward return to where each page was left', async () => {
  scroll(700);
  await go('PUSH', 'second');
  scroll(120);
  await go('PUSH', 'third');
  await go('POP', 'second');
  expect(y).toBe(120);
  await go('POP', 'first');
  expect(y).toBe(700);
  await go('POP', 'second');
  expect(y).toBe(120);
});

test('the shorter page being left does not overwrite the place of the one before it', async () => {
  scroll(700);
  await go('PUSH', 'short');
  // The browser reports the jump to the top only after the new page is on the screen.
  scroll(0);
  await go('POP', 'first');
  expect(y).toBe(700);
});

test('going back to a page from before a reload opens it at its top', async () => {
  scroll(300);
  await go('POP', 'unknown');
  expect(y).toBe(0);
});

test('the browser does not move the page by itself: it would do it while the page being left is still shown', () => {
  expect(window.history.scrollRestoration).toBe('manual');
});

test('a new page takes the focus to its content; back and the first page leave it alone', async () => {
  const main = document.querySelector('main');
  expect(document.activeElement).toBe(document.body);
  document.querySelector('a').focus();
  await go('PUSH', 'second');
  expect(document.activeElement).toBe(main);
  document.querySelector('a').focus();
  await go('POP', 'first');
  expect(document.activeElement).toBe(document.querySelector('a'));
});
