// The colour theme. The choice is kept on this device, and the light theme is used until one is made.
// index.html applies it before the first paint, and index.css has the colours.
export const THEME = { LIGHT: 'light', DARK: 'dark', SYSTEM: 'system' };

const KEY = 'theme';
const PAGE_COLORS = { light: '#f5f5f0', dark: '#111413' }; // --canvas, for the bar of a phone browser

let choice = THEME.LIGHT;
const listeners = new Set();
const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)');

function apply() {
  const dark = choice === THEME.DARK || (choice === THEME.SYSTEM && Boolean(systemDark()?.matches));
  const theme = dark ? THEME.DARK : THEME.LIGHT;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLORS[theme]);
}

const change = (value) => {
  choice = Object.values(THEME).includes(value) ? value : THEME.LIGHT;
  apply();
  listeners.forEach((listener) => listener());
};

export const getTheme = () => choice;
export const subscribeToTheme = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function setTheme(value) {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // The browser keeps nothing (a private window): the choice holds until the page is closed.
  }
  change(value);
}

// Called once, when the app starts. It also follows the device, and a choice made in another tab.
export function startTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // As above.
  }
  change(saved);
  systemDark()?.addEventListener?.('change', apply);
  window.addEventListener('storage', (event) => { if (event.key === KEY) change(event.newValue); });
}
