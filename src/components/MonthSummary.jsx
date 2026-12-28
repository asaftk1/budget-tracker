import dayjs from 'dayjs';
import { AlertCircle, AlertTriangle, Plus } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import Money from './Money';
import { formatMonth } from '../lib/months';
import { cn } from '../lib/utils';
import { SOURCE_LABELS } from '../constants';

// The answer to "how much did I spend this month, and how much is left".
//   overview  what monthOverview returns
// When a card statement is missing, the numbers themselves say so: "at least" what was spent, "up to" what
// is left. Without income nothing is said about what is left. The average is only a reference, never a
// comparison, because the month may not be over.
export default function MonthSummary({ month, today, overview, onAddIncome, onImport }) {
  const { spent, income, left, missing, average } = overview;
  const partial = missing.length > 0;
  const inCredit = spent < 0; // refunds above the spending
  const share = income > 0 ? Math.min(100, Math.max(0, (spent / income) * 100)) : 0;
  const thisMonth = month === today.slice(0, 7);

  return (
    <Card className="p-card" data-summary="">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {inCredit ? `ב${formatMonth(month)} הזיכויים גדולים מההוצאות ב` : thisMonth ? 'הוצאת עד היום' : `הוצאת ב${formatMonth(month)}`}
          </p>
          <p className="flex flex-wrap items-baseline gap-x-2">
            {partial && !inCredit && <span className="text-section">לפחות</span>}
            <Money agorot={Math.abs(spent)} fractionDigits={0} className={cn('text-hero', !inCredit && 'text-expense')} />
            {partial && <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning">חלקי</span>}
          </p>
        </div>

        {income > 0 ? (
          <div>
            <p className="text-sm text-muted-foreground">מתוך הכנסות של <Money agorot={income} fractionDigits={0} className="font-semibold text-income" /></p>
            {left >= 0 ? (
              <p className="text-title text-income">נשארו {partial && 'עד '}<Money agorot={left} fractionDigits={0} /></p>
            ) : (
              <p className="flex items-center gap-1.5 text-title text-danger">
                <AlertTriangle size={20} aria-hidden="true" />
                <span>חריגה של {partial && 'לפחות '}<Money agorot={-left} fractionDigits={0} /></span>
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground">לא נרשמה הכנסה ב{formatMonth(month)}</p>
            <Button variant="secondary" onClick={onAddIncome}><Plus size={18} aria-hidden="true" />הוספת הכנסה</Button>
          </div>
        )}
      </div>

      {income > 0 && (
        <div
          role="img"
          aria-label={`ההוצאות הן ${Math.round(share)} אחוז מההכנסות`}
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-expense" style={{ width: `${share}%` }} />
        </div>
      )}

      {(thisMonth || average) && (
        <p className="mt-3 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          {thisMonth && <span>יום {dayjs(today).date()} מתוך {dayjs(today).daysInMonth()}</span>}
          {average && (
            <span>
              {average.months === 1 ? 'החודש המלא הקודם' : `ממוצע ${average.months} החודשים המלאים הקודמים`}: <Money agorot={average.agorot} fractionDigits={0} />
            </span>
          )}
        </p>
      )}

      {partial && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-control bg-warning-soft px-3 py-1.5 text-sm text-warning">
          <ul>
            {missing.map(({ source, open }) => (
              <li key={source}>
                <AlertCircle size={14} className="me-1.5 inline align-[-2px]" aria-hidden="true" />
                דף {SOURCE_LABELS[source]} ל{formatMonth(month)} {open ? 'יובא לפני מועד החיוב, וייתכנו בו עוד חיובים' : 'עוד לא יובא'}
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" className="-mx-2 text-warning underline underline-offset-4" onClick={onImport}>ייבוא דף</Button>
        </div>
      )}
    </Card>
  );
}
