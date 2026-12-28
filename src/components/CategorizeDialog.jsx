import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import Bidi from './Bidi';
import Money from './Money';
import { Button } from './ui/button';
import { ChoiceGroup } from './ui/choice';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { useToast } from './ui/toast';
import useTransactions from '../hooks/useTransactions';
import { cleanCategoryName, dedupeCategories, findCategory, frequentCategories } from '../lib/categories';
import { categorySuggester, merchantsToCategorize } from '../lib/categorySuggestions';
import { SAVE_FAILED_MESSAGE, TYPE } from '../constants';

const MERCHANTS_AT_A_TIME = 10;
const CHIPS = 5;

// Without a connection Firestore holds the write until there is one, and gives no answer meanwhile.
const SLOW_MS = 4000;
const SLOW_MESSAGE = 'עדיין אין תשובה מהשרת. הקטגוריות יישמרו כשהחיבור יחזור, כל עוד הדף נשאר פתוח.';

const merchantsText = (n) => (n === 1 ? 'בית עסק אחד' : `${n} בתי עסק`);

// Choose a category once for every merchant that has none. It goes to all its transactions without a category,
// and is remembered for the next imports. A guess is chosen in advance and marked, and nothing is saved before
// the button is pressed.
export default function CategorizeDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); event.target.focus(); }}>
        <DialogHeader>
          <DialogTitle>סיווג לפי בית עסק</DialogTitle>
          <p className="text-sm text-muted-foreground">הבחירה חלה על כל הפעולות הלא מסווגות של בית העסק, ותיזכר לייבוא הבא.</p>
        </DialogHeader>
        <CategorizeForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CategorizeForm({ onDone }) {
  const { transactions, categories, categorizeMerchants } = useTransactions();
  const showToast = useToast();
  const listRef = useRef(null);
  // As it was when the dialog opened: a merchant must not vanish from under the finger while it is saved.
  const [merchants, setMerchants] = useState(() => {
    const suggest = categorySuggester(transactions, categories);
    return merchantsToCategorize(transactions).map((entry) => ({ ...entry, suggestion: suggest(entry.merchant) }));
  });
  const [choices, setChoices] = useState({}); // merchant key -> category, once the user has touched it
  const [saving, setSaving] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!saving) return undefined;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [saving]);

  const frequent = useMemo(() => frequentCategories(transactions, TYPE.EXPENSE, CHIPS), [transactions]);
  const allCategories = useMemo(() => dedupeCategories(categories), [categories]);

  const shown = merchants.slice(0, MERCHANTS_AT_A_TIME);
  const valueOf = ({ key, suggestion }) => choices[key] ?? suggestion?.category ?? '';
  const chosen = shown.filter((entry) => cleanCategoryName(valueOf(entry)));

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      await categorizeMerchants(chosen.map((entry) => ({ merchant: entry.merchant, category: valueOf(entry) })));
    } catch (e) {
      console.error('Failed to save the categories of merchants', e);
      // The choices stay, so nothing is lost.
      if (listRef.current) setError(SAVE_FAILED_MESSAGE);
      else showToast({ message: `הקטגוריות לא נשמרו. ${SAVE_FAILED_MESSAGE}` });
      return;
    } finally {
      setSaving(false);
    }
    showToast({ message: `נשמרה קטגוריה ל${chosen.length === 1 ? 'בית עסק אחד' : `-${chosen.length} בתי עסק`}` });
    if (!listRef.current) return; // closed meanwhile
    // Those that were left without a category go to the end, so they do not hold up the others.
    const next = merchants.slice(MERCHANTS_AT_A_TIME);
    if (next.length === 0) {
      onDone();
      return;
    }
    setMerchants([...next, ...shown.filter((entry) => !chosen.includes(entry))]);
    listRef.current.closest('[role=dialog]').scrollTop = 0;
    listRef.current.focus();
  };

  return (
    <div className="mt-4">
      {/* A fieldset is as wide as its longest name, unless told otherwise. */}
      <fieldset disabled={saving} className="min-w-0 disabled:opacity-60">
        <ul ref={listRef} tabIndex={-1} aria-label="בתי עסק בלי קטגוריה" className="divide-y focus:outline-none">
          {shown.map((entry) => (
            <Merchant
              key={entry.key}
              entry={entry}
              value={valueOf(entry)}
              frequent={frequent}
              onChange={(category) => setChoices((prev) => ({ ...prev, [entry.key]: category }))}
            />
          ))}
        </ul>
      </fieldset>
      <datalist id="categorize-options">
        {allCategories.map((name) => <option key={name} value={name} />)}
      </datalist>

      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <p role="status" className="text-sm text-muted-foreground">{slow && SLOW_MESSAGE}</p>

      {/* Stays in reach while the list scrolls. */}
      <div className="sticky -bottom-card -mx-card -mb-card mt-2 space-y-2 border-t bg-card px-card pb-card pt-3">
        {merchants.length > shown.length && (
          <p className="text-xs text-muted-foreground">אחרי השמירה יוצגו עוד {merchantsText(merchants.length - shown.length)}.</p>
        )}
        <div className="flex gap-3">
          <Button type="button" className="flex-1" disabled={saving || chosen.length === 0} onClick={save}>
            {saving ? 'שומר…' : `שמירה (${merchantsText(chosen.length)})`}
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>סגור</Button>
        </div>
      </div>
    </div>
  );
}

function Merchant({ entry: { key, merchant, count, agorot, suggestion }, value, frequent, onChange }) {
  // The guess comes first, then what is used most.
  const chips = dedupeCategories([suggestion?.category, ...frequent]);
  const guessed = suggestion && value === suggestion.category;

  return (
    <li className="space-y-2 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <Bidi className="min-w-0 truncate font-semibold">{merchant}</Bidi>
        <span className="shrink-0 text-sm text-muted-foreground">
          {count > 1 && `${count} פעולות · `}<Money agorot={agorot} />
        </span>
      </div>
      {chips.length > 0 && (
        <ChoiceGroup
          label={`קטגוריה של ${merchant}`}
          options={chips.map((name) => ({ value: name, label: name }))}
          value={findCategory(chips, value)}
          onChange={onChange}
        />
      )}
      {guessed && (
        <p className="text-xs text-muted-foreground">
          <Sparkles size={14} className="me-1 inline align-[-2px]" aria-hidden="true" />
          {suggestion.like ? <>הצעה, כמו <Bidi>{suggestion.like}</Bidi></> : 'הצעה. כדאי לבדוק לפני השמירה'}
        </p>
      )}
      <Input
        id={`categorize-${key}`}
        aria-label={`קטגוריה אחרת ל${merchant}`}
        list="categorize-options"
        autoComplete="off"
        placeholder={chips.length > 0 ? 'או קטגוריה אחרת' : 'לדוגמה: מזון וצריכה'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </li>
  );
}
