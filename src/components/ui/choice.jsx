import { useId } from 'react';
import { cn } from '../../lib/utils';

// Pick one of a few options, shown as chips or as one segmented bar. Built on native radio buttons:
// the group is a single Tab stop, the arrow keys move inside it and Enter submits the form.
//   label:   accessible name of the group
//   options: [{ value, label }]
//   value:   the selected value; nothing is selected when it matches no option
const ITEM = 'flex min-h-touch cursor-pointer items-center justify-center rounded-control border px-3 text-sm transition-colors sm:min-h-9 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-checked:border-primary peer-checked:font-semibold peer-checked:text-primary';
// The inset shadow doubles the border of the selected option, so it does not rely on colour alone.
const SELECTED_EDGE = 'peer-checked:shadow-[inset_0_0_0_1px_rgb(var(--primary))]';
const VARIANTS = {
  chips: { group: 'flex flex-wrap gap-2', item: 'border-input bg-background hover:bg-muted peer-checked:bg-primary-soft' },
  segments: {
    group: 'grid auto-cols-fr grid-flow-col gap-1 rounded-control bg-muted p-1',
    item: 'border-transparent text-muted-foreground hover:text-foreground peer-checked:bg-background',
  },
};

export function ChoiceGroup({ label, options, value, onChange, variant = 'chips', className }) {
  const name = useId();
  const v = VARIANTS[variant];
  return (
    <div role="radiogroup" aria-label={label} className={cn(v.group, className)}>
      {options.map((option) => (
        <label key={option.value} className="relative min-w-0">
          <input
            type="radio"
            name={name}
            className="peer sr-only"
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span className={cn(ITEM, SELECTED_EDGE, v.item)}>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
