import { getTheme, setTheme, startTheme, subscribeToTheme } from './theme';

let system; // what matchMedia returns
const shown = () => document.documentElement.dataset.theme;

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#f5f5f0">';
  system = { matches: false, addEventListener: (name, listener) => { system.change = listener; } };
  window.matchMedia = () => system;
});

test('light until a choice is made, also on a dark device or after an unknown value', () => {
  system.matches = true;
  startTheme();
  expect([getTheme(), shown()]).toEqual(['light', 'light']);
  localStorage.setItem('theme', 'pink');
  startTheme();
  expect([getTheme(), shown()]).toEqual(['light', 'light']);
});

test('a choice is applied at once, told to the screen and kept for the next visit', () => {
  startTheme();
  const listener = jest.fn();
  const stop = subscribeToTheme(listener);
  setTheme('dark');
  expect(shown()).toBe('dark');
  expect(document.querySelector('meta').content).toBe('#111413');
  expect(listener).toHaveBeenCalledTimes(1);
  stop();

  delete document.documentElement.dataset.theme;
  startTheme();
  expect([getTheme(), shown()]).toEqual(['dark', 'dark']);
});

test('the automatic choice follows the device while the app is open', () => {
  startTheme();
  setTheme('system');
  expect(shown()).toBe('light');
  system.matches = true;
  system.change();
  expect(shown()).toBe('dark');
});

test('a choice in another tab is followed', () => {
  startTheme();
  window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'dark' }));
  expect(shown()).toBe('dark');
});

test('works when the browser keeps nothing', () => {
  const blocked = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  setTheme('dark');
  blocked.mockRestore();
  expect(shown()).toBe('dark');
});
