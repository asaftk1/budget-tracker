import { useSyncExternalStore } from 'react';
import { ChoiceGroup } from './ui/choice';
import { getTheme, setTheme, subscribeToTheme, THEME } from '../lib/theme';
import { cn } from '../lib/utils';

const OPTIONS = [
  { value: THEME.LIGHT, label: 'בהיר' },
  { value: THEME.DARK, label: 'כהה' },
  { value: THEME.SYSTEM, label: 'אוטומטי' }, // like the device
];

export default function ThemeChoice({ className }) {
  const theme = useSyncExternalStore(subscribeToTheme, getTheme);
  return (
    <div className={cn(className)}>
      <p className="mb-1.5 px-1 text-xs text-muted-foreground" aria-hidden="true">מצב תצוגה</p>
      <ChoiceGroup label="מצב תצוגה" variant="segments" options={OPTIONS} value={theme} onChange={setTheme} />
    </div>
  );
}
