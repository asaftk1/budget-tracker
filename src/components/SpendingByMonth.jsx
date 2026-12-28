import { displayMoney } from './Money';
import { formatMonth, formatMonthShort } from '../lib/months';
import { cn } from '../lib/utils';

const whole = (agorot) => displayMoney(agorot, { fractionDigits: 0 });

// The spending of the last months as bars, oldest first (from the right, like the text). The chosen month
// is in colour and the others are context; pressing one chooses it. A month that still lacks a statement
// says so, and one in which refunds exceed the spending has no bar.
//   months: what spendingByMonth returns
export default function SpendingByMonth({ months, chosen, onChoose }) {
  const most = Math.max(1, ...months.map(({ spent }) => spent));

  return (
    <div className="flex h-52 gap-1 sm:gap-4">
      {months.map(({ month, spent, partial }) => {
        const height = `${Math.max(0, (spent / most) * 100)}%`;
        const isChosen = month === chosen;
        return (
          <button
            key={month}
            type="button"
            aria-pressed={isChosen}
            aria-label={[formatMonth(month), `${spent < 0 ? 'זיכוי נטו' : 'הוצאות'} ${whole(Math.abs(spent))}`, partial && 'חלקי'].filter(Boolean).join(', ')}
            onClick={() => onChoose(month)}
            className="group flex min-w-0 flex-1 flex-col items-center rounded-control px-0.5 pb-1 text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="relative mt-6 w-full max-w-16 flex-1 border-b">
              <span className={cn('absolute inset-x-1 bottom-0 rounded-t', isChosen ? 'bg-expense' : 'bg-de-emphasis')} style={{ height }} />
              {/* The shekel sign is in the title of the card: with it the numbers do not fit on a phone. */}
              <span dir="ltr" className={cn('absolute inset-x-0 whitespace-nowrap pb-1 text-center tabular-nums', isChosen ? 'font-semibold' : 'text-muted-foreground')} style={{ bottom: height }}>
                {spent < 0 && '+'}{whole(Math.abs(spent)).replace(/\s*₪/, '')}
              </span>
            </span>
            <span className={cn('mt-1.5', isChosen && 'font-semibold')}>{formatMonthShort(month)}</span>
            <span className="h-[1.125rem] text-warning">{partial && 'חלקי'}</span>
          </button>
        );
      })}
    </div>
  );
}
