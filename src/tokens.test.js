import { readFileSync } from 'fs';
import path from 'path';

// The colour tokens live in index.css as RGB channels. These are the pairs the UI puts on top of
// each other; each has to keep its WCAG AA ratio (4.5 for text, 3 for borders, icons and bars).
const css = readFileSync(path.join(__dirname, 'index.css'), 'utf8');

const token = (name) => {
  const value = new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim();
  if (value === undefined) throw new Error(`missing token --${name}`);
  const alias = /^var\(--([\w-]+)\)$/.exec(value);
  return alias ? token(alias[1]) : value.split(/\s+/).map(Number);
};
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

describe('design token contrast', () => {
  test.each([
    ['foreground', 'canvas'],
    ['foreground', 'card'],
    ['foreground', 'muted'],
    ['muted-foreground', 'canvas'],
    ['muted-foreground', 'card'],
    ['muted-foreground', 'muted'],
    ['primary-foreground', 'primary'],
    ['primary-foreground', 'primary-hover'],
    ['primary', 'card'],
    ['primary', 'canvas'],
    ['primary', 'primary-soft'],
    ['primary', 'muted'],
    ['income', 'card'],
    ['income', 'canvas'],
    ['income', 'income-soft'],
    ['expense', 'card'],
    ['expense', 'muted'],
    ['danger', 'card'],
    ['danger', 'canvas'],
    ['danger', 'danger-soft'],
    ['primary-foreground', 'danger'],
    ['warning', 'card'],
    ['warning', 'warning-soft'],
  ])('%s text on %s is at least 4.5:1', (text, surface) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  test.each([
    ['input', 'card'],
    ['ring', 'card'],
    ['ring', 'canvas'],
    ['de-emphasis', 'card'],
  ])('%s against %s is at least 3:1', (mark, surface) => {
    expect(contrast(mark, surface)).toBeGreaterThanOrEqual(3);
  });
});
