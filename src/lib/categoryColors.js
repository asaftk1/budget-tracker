import { categoryKey } from './categories';
import { categoryTotals } from './summaries';
import { CHART_COLORS, UNCATEGORIZED } from '../constants';

const { palette } = CHART_COLORS;

// A number that depends on nothing but the name.
const hash = (key) => [...key].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) % 1000003, 0);

// The colours of the categories in charts: Map of category key -> colour. Only the biggest categories have
// one, because more colours than that cannot be told apart; the rest are grey. It takes all the transactions,
// not the ones on the screen, so choosing a period repaints nothing. A colour goes by the name (or is the next
// free one, when two names meet), so categories that change places keep theirs.
export function categoryColors(transactions) {
  const biggest = categoryTotals(transactions).spending
    .filter(({ name, agorot }) => agorot > 0 && name !== UNCATEGORIZED)
    .slice(0, palette.length)
    .map(({ name }) => categoryKey(name))
    .sort();

  const colors = new Map();
  const taken = new Set();
  for (const key of biggest) {
    let slot = hash(key) % palette.length;
    while (taken.has(slot)) slot = (slot + 1) % palette.length;
    taken.add(slot);
    colors.set(key, palette[slot]);
  }
  return colors;
}
