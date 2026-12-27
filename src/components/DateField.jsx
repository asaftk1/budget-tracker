import { Input } from './ui/input';
import { Label } from './ui/label';
import { formatLongDate } from '../lib/formatDate';
import { cn } from '../lib/utils';

// Dates outside of this were mistyped ("27/12/26" is the year 26). With a maximum browsers also stop at four
// digits for the year.
export const [MIN_DATE, MAX_DATE] = ['2000-01-01', '2099-12-31'];

// A date input with the chosen date spelled out in Hebrew next to its label: the browser draws the field
// in its own language, where 03/04 can be read both ways.
//   before:  quick choices shown next to the field
//   errorId: id of the error text, when there is one
export default function DateField({ id, label, value, before, errorId, ...props }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        <span id={`${id}-text`} className="text-sm text-muted-foreground">{formatLongDate(value)}</span>
      </div>
      <div className="flex gap-2">
        {before}
        <Input id={id} type="date" min={MIN_DATE} max={MAX_DATE} value={value} className="min-w-0" {...props} aria-describedby={cn(`${id}-text`, errorId)} />
      </div>
    </>
  );
}
