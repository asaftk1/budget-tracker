import Money from './Money';
import { formatMonth } from '../lib/months';
import { cn } from '../lib/utils';

const SHOWN = 12;

// Income against spending, month by month. Every bar has its name and its amount in writing, so nothing
// depends on the colours or on hovering. All the bars are on one scale.
//   months: what monthlyTotals returns
export default function MonthlyTotals({ months }) {
  const shown = months.slice(0, SHOWN);
  const most = Math.max(1, ...shown.flatMap(({ income, spent }) => [income, spent]));

  return (
    <>
      <ul className="space-y-5">
        {shown.map(({ month, income, spent, partial }) => (
          <li key={month}>
            <p className="flex items-baseline justify-between gap-3 text-sm font-medium">
              {formatMonth(month)}
              {partial && <span className="text-xs text-warning">חלקי</span>}
            </p>
            <TotalBar label="הכנסות" agorot={income} most={most} color="bg-income" />
            <TotalBar label="הוצאות" agorot={spent} most={most} color="bg-expense" />
          </li>
        ))}
      </ul>
      {months.length > SHOWN && <p className="mt-5 text-xs text-muted-foreground">מוצגים {SHOWN} החודשים האחרונים</p>}
    </>
  );
}

// Refunds above the spending of a month leave no bar, only the amount in credit.
function TotalBar({ label, agorot, most, color }) {
  return (
    <div className="mt-1.5 flex items-center gap-2 text-xs">
      <span className="w-11 shrink-0 text-muted-foreground">{label}</span>
      <span className="flex-1" aria-hidden="true">
        <span className={cn('block h-2.5 rounded-e', color)} style={{ width: `${Math.max(0, (agorot / most) * 100)}%` }} />
      </span>
      <Money agorot={Math.abs(agorot)} prefix={agorot < 0 ? '+' : ''} fractionDigits={0} className="min-w-[4.25rem] shrink-0 text-end" />
    </div>
  );
}
