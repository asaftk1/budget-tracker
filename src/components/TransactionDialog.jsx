import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { Trash2 } from 'lucide-react';
import { Button } from './ui/button';
import { ChoiceGroup } from './ui/choice';
import Bidi from './Bidi';
import DateField, { MAX_DATE, MIN_DATE } from './DateField';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useToast } from './ui/toast';
import Money from './Money';
import useTransactions from '../hooks/useTransactions';
import { dedupeCategories, findCategory, frequentCategories } from '../lib/categories';
import { dayKey, purchaseDay } from '../lib/transactions';
import { formatLongDate } from '../lib/formatDate';
import { amountError, formatMoney, fromAgorot, getAgorot, toAgorot, MAX_AMOUNT_AGOROT } from '../lib/money';
import { SAVE_FAILED_MESSAGE, SOURCE_LABELS, TYPE } from '../constants';

const TYPE_OPTIONS = [{ value: TYPE.EXPENSE, label: TYPE.EXPENSE }, { value: TYPE.INCOME, label: TYPE.INCOME }];
// On a card statement, money coming in is a refund (see isRefund in lib/transactions).
const CARD_TYPE_OPTIONS = [TYPE_OPTIONS[0], { value: TYPE.INCOME, label: 'זיכוי' }];

// Form messages for amountError() codes.
const AMOUNT_MESSAGES = {
  required: 'יש להזין סכום',
  invalid: 'הסכום חייב להיות מספר גדול מאפס',
  'too-large': `הסכום גבוה מדי (מקסימום ${formatMoney(MAX_AMOUNT_AGOROT, { fractionDigits: 0 })})`,
};

// Without a connection Firestore holds the write until there is one, and gives no answer meanwhile.
const SLOW_SAVE_MS = 4000;
const SLOW_SAVE_MESSAGE = 'עדיין אין תשובה מהשרת. הפעולה תישמר כשהחיבור יחזור, כל עוד הדף נשאר פתוח.';

// "1,250.50" may be typed as is. A comma anywhere else ("12,5") stays for the validation to refuse:
// guessing what it meant could be wrong by a factor of ten.
const withoutThousands = (text) =>
  (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text.trim()) ? text.replace(/,/g, '') : text);

// The errors to show next to the fields, in the order the fields appear.
function validate({ amount, category, date }) {
  const errors = {};
  const amountCode = amountError(amount);
  if (amountCode) errors.amount = AMOUNT_MESSAGES[amountCode];
  if (!category.trim()) errors.category = 'יש לבחור קטגוריה';
  if (!date) errors.date = 'יש לבחור תאריך';
  // Five digits for the year sort before the others, so the length is checked too.
  else if (date.length > 10 || date < MIN_DATE || date > MAX_DATE) errors.date = 'השנה צריכה להיות בארבע ספרות, למשל 2026';
  return errors;
}

// "149.90" and "86", as one would type them.
const amountText = (agorot) => fromAgorot(agorot).toFixed(agorot % 100 === 0 ? 0 : 2);

const emptyFields = (date) => ({ amount: '', category: '', date, description: '' });

// Add a transaction, or edit the one given. Self-contained: it reads the categories, saves, and says
// what happened. A new transaction starts as an expense dated today (or with initialType and
// initialDate) with the cursor in the amount, so "amount, category, Enter" is all it takes.
export default function TransactionDialog({ open, onOpenChange, transaction = null, initialType, initialDate }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          // Editing starts at the dialog itself, so the phone keyboard does not cover it.
          (transaction ? event.target : event.target.querySelector('[name=amount]')).focus();
        }}
      >
        <TransactionForm transaction={transaction} initialType={initialType} initialDate={initialDate} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function TransactionForm({ transaction, initialType = TYPE.EXPENSE, initialDate, onDone }) {
  const { transactions, categories, saveTransaction, undoAdd, deleteTransaction } = useTransactions();
  const showToast = useToast();
  const formRef = useRef(null);
  const [today, yesterday] = [0, 1].map((days) => dayjs().subtract(days, 'day').format('YYYY-MM-DD'));

  const [type, setType] = useState(transaction?.type ?? initialType);
  const [fields, setFields] = useState(() => (transaction
    ? {
      amount: amountText(getAgorot(transaction)),
      category: transaction.category ?? '',
      date: dayKey(transaction.date) ?? '',
      description: transaction.description ?? '',
    }
    : emptyFields(initialDate ?? today)));
  const [errors, setErrors] = useState({}); // by field name, and "save" for a failed write
  const [saving, setSaving] = useState(false);
  // Shown inside the dialog while it is open: what the last save did, or why this one is waiting.
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (!saving) return undefined;
    const timer = setTimeout(() => setNotice({ message: SLOW_SAVE_MESSAGE }), SLOW_SAVE_MS);
    return () => clearTimeout(timer);
  }, [saving]);

  const categoryOptions = useMemo(() => dedupeCategories(categories), [categories]);
  // A refund gives back something that was bought, so a card charge always gets the categories of spending.
  const boughtWithCard = Boolean(transaction?.source);
  const frequent = useMemo(
    () => frequentCategories(transactions, boughtWithCard ? TYPE.EXPENSE : type),
    [transactions, type, boughtWithCard]
  );
  // An imported transaction is named by its merchant. Free text goes to its own field and never to
  // merchant, which the import and the recurring charges use as a key.
  const merchant = transaction?.merchant;

  const setField = (name, value) => {
    setFields((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };
  // Props shared by the text fields.
  const bind = (name) => ({
    id: `transaction-${name}`,
    name,
    value: fields[name],
    onChange: (event) => setField(name, event.target.value),
    invalid: Boolean(errors[name]),
    'aria-describedby': errors[name] ? `transaction-${name}-error` : undefined,
  });

  // report is showToast, or setNotice while the dialog is still open.
  const undo = async (saved, report) => {
    try {
      await undoAdd(saved);
      report({ message: 'ההוספה בוטלה' });
    } catch (e) {
      console.error('Failed to undo an added transaction', e);
      report({ message: 'הביטול נכשל. הפעולה עדיין שמורה.' });
    }
  };

  const save = async ({ addAnother = false } = {}) => {
    if (saving) return;
    const amount = withoutThousands(fields.amount);
    const { category, date } = fields;
    const description = fields.description.trim();

    const problems = validate({ amount, category, date });
    setErrors(problems);
    const [firstProblem] = Object.keys(problems);
    if (firstProblem) {
      formRef.current.elements[firstProblem].focus();
      return;
    }

    let saved;
    setNotice(null);
    setSaving(true);
    try {
      saved = await saveTransaction({
        // An emptied description is still sent, so an edit clears the stored one.
        formData: { date, category, amount, ...((description || transaction?.description) && { description }) },
        type,
        editTransaction: transaction,
      });
    } catch (e) {
      console.error('Failed to save transaction', e);
      // The form stays as typed, so nothing is lost.
      setNotice(null);
      if (formRef.current) setErrors({ save: SAVE_FAILED_MESSAGE });
      else showToast({ message: `ה${type} לא נשמרה. ${SAVE_FAILED_MESSAGE}` });
      return;
    } finally {
      setSaving(false);
    }
    if (!saved) return;

    // On a slow connection the dialog may have been closed, or even opened again for the next
    // transaction, before this save finished. Then only say what happened.
    const stillOpen = Boolean(formRef.current);
    const report = addAnother && stillOpen ? setNotice : showToast;
    report(transaction ? { message: 'השינויים נשמרו' } : {
      message: <>נשמרה {type}: <Money agorot={toAgorot(amount)} /> · <Bidi>{category.trim()}</Bidi></>,
      actionLabel: 'ביטול',
      onAction: () => undo(saved, report),
    });
    if (!stillOpen) return;
    if (addAnother) {
      setFields(emptyFields(date));
      formRef.current.elements.amount.focus();
    } else {
      onDone();
    }
  };

  const newTitle = type === TYPE.INCOME ? 'הכנסה חדשה' : 'הוצאה חדשה';

  return (
    <>
      <DialogHeader>
        <DialogTitle>{transaction ? 'עריכת פעולה' : newTitle}</DialogTitle>
        {merchant && (
          <p className="text-sm text-muted-foreground">
            <Bidi className="font-medium text-foreground">{merchant}</Bidi>
            {[SOURCE_LABELS[transaction.source], formatLongDate(purchaseDay(transaction))].filter(Boolean).map((detail) => ` · ${detail}`)}
          </p>
        )}
      </DialogHeader>

      <div role="status">
        {notice && (
          <div className="mt-3 flex min-h-touch items-center justify-between gap-3 rounded-control bg-muted px-3 py-1.5 text-sm">
            <span className="min-w-0">{notice.message}</span>
            {notice.onAction && (
              <button
                type="button"
                onClick={() => { setNotice(null); notice.onAction(); formRef.current.elements.amount.focus(); }}
                className="-me-2 h-touch shrink-0 rounded-control px-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {notice.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>

      <form ref={formRef} noValidate className="mt-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="space-y-4">
          <ChoiceGroup label="סוג פעולה" variant="segments" options={transaction?.source ? CARD_TYPE_OPTIONS : TYPE_OPTIONS} value={type} onChange={setType} />

          <div>
            <Label htmlFor="transaction-amount">סכום</Label>
            <div className="relative">
              {/* A text field with the number keypad: a number field changes the amount on an arrow key
                  and drops mistyped characters without a word. */}
              <Input {...bind('amount')} inputSize="xl" inputMode="decimal" autoComplete="off" placeholder="0.00" dir="ltr" className="pe-12 text-end" />
              <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-title text-muted-foreground" aria-hidden="true">₪</span>
            </div>
            <FieldError name="amount" errors={errors} />
          </div>

          <div>
            <Label htmlFor="transaction-category">קטגוריה</Label>
            {frequent.length > 0 && (
              <ChoiceGroup
                label="קטגוריות נפוצות"
                className="mb-2"
                options={frequent.map((name) => ({ value: name, label: name }))}
                value={findCategory(frequent, fields.category)}
                onChange={(name) => setField('category', name)}
              />
            )}
            <Input {...bind('category')} list="category-options" autoComplete="off" placeholder={frequent.length > 0 ? 'או קטגוריה אחרת' : 'לדוגמה: מזון וצריכה'} />
            <datalist id="category-options">
              {categoryOptions.map((name) => <option key={name} value={name} />)}
            </datalist>
            <FieldError name="category" errors={errors} />
            {merchant && <p className="mt-1.5 text-xs text-muted-foreground">הקטגוריה תיזכר גם לייבוא הבא של בית העסק.</p>}
          </div>

          <div>
            {/* A statement row is dated on the last day of the month it counts in, not on the day it was
                bought (shown at the top), so "today" and "yesterday" are only for manual entries. */}
            <DateField
              {...bind('date')}
              label={merchant ? 'תאריך לסיכום החודשי' : 'תאריך'}
              errorId={errors.date && 'transaction-date-error'}
              before={!merchant && (
                <ChoiceGroup
                  label="תאריך מהיר"
                  className="shrink-0"
                  options={[{ value: today, label: 'היום' }, { value: yesterday, label: 'אתמול' }]}
                  value={fields.date}
                  onChange={(date) => setField('date', date)}
                />
              )}
            />
            <FieldError name="date" errors={errors} />
          </div>

          {!merchant && (
            <div>
              <Label htmlFor="transaction-description">תיאור (רשות)</Label>
              <Input {...bind('description')} autoComplete="off" />
            </div>
          )}

          {errors.save && <p role="alert" className="text-sm text-danger">{errors.save}</p>}
        </div>

        {/* Stays in reach when the sheet is taller than the screen and scrolls. */}
        <div className="sticky -bottom-card -mx-card -mb-card mt-2 flex gap-3 bg-card px-card pb-card pt-2">
          <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'שומר…' : 'שמור'}</Button>
          {transaction && (
            <Button type="button" variant="outlineDanger" disabled={saving} onClick={() => { onDone(); deleteTransaction(transaction); }}>
              <Trash2 size={16} aria-hidden="true" />מחיקה
            </Button>
          )}
          {!transaction && (
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => save({ addAnother: true })}>
              שמור והוסף עוד
            </Button>
          )}
        </div>
      </form>
    </>
  );
}

const FieldError = ({ name, errors }) => (errors[name]
  ? <p id={`transaction-${name}-error`} role="alert" className="mt-1.5 text-sm text-danger">{errors[name]}</p>
  : null);
