import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';
import { useMonth } from '../contexts/MonthContext';
import { addMonths, formatMonth, monthOptions } from '../lib/months';

// ‹ December 2026 ›: step one month at a time, or press the name to jump to any month that has
// transactions. In Hebrew earlier is to the right, so "previous" is the first button and points right.
// Written in Hebrew whatever the browser language, unlike a native month input.
export default function MonthStepper({ transactions, disabled = false }) {
  const { month, setMonth } = useMonth();
  const months = monthOptions(transactions, month);

  return (
    <div className="flex items-center justify-between gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="החודש הקודם"
        disabled={disabled || month <= months[months.length - 1]}
        onClick={() => setMonth(addMonths(month, -1))}
      >
        <ChevronRight size={20} aria-hidden="true" />
      </Button>

      <div className="relative">
        <label htmlFor="selected-month" className="sr-only">חודש</label>
        <select
          id="selected-month"
          value={month}
          disabled={disabled}
          onChange={(event) => setMonth(event.target.value)}
          className="h-touch min-w-[10.5rem] cursor-pointer appearance-none rounded-control bg-transparent pe-8 ps-3 text-center text-title transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent sm:h-10"
        >
          {months.map((option) => <option key={option} value={option} className="text-base font-normal">{formatMonth(option)}</option>)}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute inset-y-0 end-2.5 my-auto text-muted-foreground" aria-hidden="true" />
      </div>

      <Button
        variant="outline"
        size="icon"
        aria-label="החודש הבא"
        disabled={disabled || month >= months[0]}
        onClick={() => setMonth(addMonths(month, 1))}
      >
        <ChevronLeft size={20} aria-hidden="true" />
      </Button>
    </div>
  );
}
