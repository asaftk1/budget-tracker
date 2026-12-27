import { Link } from 'react-router-dom';
import Bidi from './Bidi';
import Money from './Money';

const SHOWN = 6;

// The categories of a month as ranked bars in one colour, each a link to its transactions. The bars are
// relative to the biggest category and the percentages to everything spent. Categories in credit come
// last, without a bar or a percentage.
//   spent, credited: what rankCategories returns
export default function CategoryBars({ spent, credited }) {
  // One leftover category is shown rather than summed up as "one more".
  const cut = spent.length > SHOWN + 1 ? SHOWN : spent.length;
  const rest = spent.slice(cut);
  const total = spent.reduce((sum, { value }) => sum + value, 0);
  const share = (value) => (value / total < 0.01 ? '<1%' : `${Math.round((value / total) * 100)}%`);

  return (
    <ul className="space-y-1">
      {spent.slice(0, cut).map(({ name, value }) => (
        <li key={name}>
          <Link
            to="/transactions"
            state={{ category: name }}
            className="-mx-2 block rounded-control px-2 py-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-baseline justify-between gap-3">
              <Bidi className="truncate">{name}</Bidi>
              <span className="shrink-0 text-sm text-muted-foreground">
                <Money agorot={value} fractionDigits={0} className="font-semibold text-foreground" />
                {' · '}
                <span dir="ltr" className="inline-block tabular-nums">{share(value)}</span>
              </span>
            </span>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(value / spent[0].value) * 100}%` }} />
            </span>
          </Link>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="flex items-baseline justify-between gap-3 py-2 text-sm text-muted-foreground">
          <span>עוד {rest.length} קטגוריות</span>
          <Money agorot={rest.reduce((sum, { value }) => sum + value, 0)} fractionDigits={0} />
        </li>
      )}
      {credited.map(({ name, value }) => (
        <li key={name} className="flex items-baseline justify-between gap-3 py-2 text-sm">
          <Bidi className="truncate">{name}</Bidi>
          <span className="shrink-0 text-muted-foreground">זיכוי נטו <Money agorot={value} prefix="+" fractionDigits={0} /></span>
        </li>
      ))}
    </ul>
  );
}
