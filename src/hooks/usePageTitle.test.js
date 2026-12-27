import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import usePageTitle from './usePageTitle';

const Page = ({ name }) => { usePageTitle(name); return null; };

test('the browser tab names the page first, then the app, and follows a change', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement('div'));
  await act(async () => { root.render(<Page name="First" />); });
  expect(document.title).toBe('First · מעקב תקציב');
  await act(async () => { root.render(<Page name="Second" />); });
  expect(document.title).toBe('Second · מעקב תקציב');
});
