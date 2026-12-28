import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CalendarRange, CalendarX, Plus, Search, SearchX, Tags, Upload } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { ChoiceGroup } from '../components/ui/choice';
import { Input } from '../components/ui/input';
import Bidi from '../components/Bidi';
import CategorizeDialog from '../components/CategorizeDialog';
import DateField from '../components/DateField';
import ImportDialog from '../components/ImportDialog';
import Money from '../components/Money';
import MonthStepper from '../components/MonthStepper';
import PageState, { StateMessage } from '../components/PageState';
import TransactionDialog from '../components/TransactionDialog';
import TransactionRow from '../components/TransactionRow';
import { useMonth } from '../contexts/MonthContext';
import usePageTitle from '../hooks/usePageTitle';
import useTransactions from '../hooks/useTransactions';
import { categoriesIn, findCategory } from '../lib/categories';
import { merchantsToCategorize } from '../lib/categorySuggestions';
import { EMPTY_FILTERS, filterTransactions, hasActiveFilter } from '../lib/filterTransactions';
import { currentMonth, formatMonth } from '../lib/months';
import { summarizeTransactions } from '../lib/summaries';
import { monthOf, sortByPurchaseDay } from '../lib/transactions';

// How many results of a search are drawn at a time: its first letter can match thousands of transactions, and
// drawing them all would freeze the screen while typing. A month is always shown whole.
const ROWS_AT_A_TIME = 100;

export default function TransactionsPage() {
  usePageTitle('פעולות');
  const { transactions, loading, error, deleteTransaction } = useTransactions();
  const { month } = useMonth();
  // The home screen links here with a category to look at.
  const { state: linkState } = useLocation();
  const [filters, setFilters] = useState(() => ({ ...EMPTY_FILTERS, category: linkState?.category ?? '' }));
  const [rangeOpen, setRangeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [categorizeOpen, setCategorizeOpen] = useState(false);
  const uncategorized = useMemo(() => merchantsToCategorize(transactions).length, [transactions]);
  // { transaction } while the form is open; without a transaction it adds a new one.
  const [form, setForm] = useState(null);
  const edit = (transaction) => setForm({ transaction });

  // Text or a date range looks through every month, newest first. Otherwise the list is one month, oldest
  // first like a statement, and a category only narrows it, so the month can still be stepped.
  const allMonths = Boolean(filters.text.trim() || filters.from || filters.to);
  const year = (allMonths ? currentMonth() : month).slice(0, 4);
  const { rows, categories, totals } = useMemo(() => {
    const { category, ...others } = filters;
    const scope = allMonths ? transactions : transactions.filter((tx) => monthOf(tx) === month);
    const inScope = filterTransactions(scope, others);
    const shown = sortByPurchaseDay(filterTransactions(inScope, { category }), { newestFirst: allMonths });
    const names = categoriesIn(inScope);
    // The chosen category stays on offer in a month that does not have it.
    if (category && !findCategory(names, category)) names.unshift(category);
    return { rows: shown, categories: names, totals: summarizeTransactions(shown) };
  }, [transactions, filters, month, allMonths]);

  const [limit, setLimit] = useState(ROWS_AT_A_TIME);
  useEffect(() => setLimit(ROWS_AT_A_TIME), [filters]);
  const drawn = allMonths ? rows.slice(0, limit) : rows;

  const setFilter = (name, value) => setFilters((prev) => ({ ...prev, [name]: value }));
  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setRangeOpen(false);
    document.querySelector('main')?.focus(); // the button that was pressed is gone
  };

  return (
    <div className="space-y-section">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-title">פעולות</h1>
          <Button variant="secondary" onClick={() => setImportOpen(true)}>
            <Upload size={18} aria-hidden="true" />ייבוא קובץ אשראי
          </Button>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <MonthStepper transactions={transactions} disabled={allMonths} />
          <div className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <label htmlFor="search-text" className="sr-only">חיפוש בכל החודשים</label>
              <Search size={18} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted-foreground" aria-hidden="true" />
              <Input
                id="search-text"
                type="search"
                className="ps-10"
                placeholder="חיפוש בית עסק, תיאור או קטגוריה"
                autoComplete="off"
                value={filters.text}
                onChange={(event) => setFilter('text', event.target.value)}
              />
            </div>
            <Button
              variant="outline"
              aria-expanded={rangeOpen}
              aria-controls="date-range"
              onClick={() => setRangeOpen(!rangeOpen)}
            >
              <CalendarRange size={18} aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">טווח תאריכים</span>
            </Button>
          </div>
        </div>

        {rangeOpen && (
          <div id="date-range" className="grid gap-4 sm:max-w-xl sm:grid-cols-2">
            <div>
              <DateField id="search-from" label="מתאריך" value={filters.from} onChange={(event) => setFilter('from', event.target.value)} />
            </div>
            <div>
              <DateField id="search-to" label="עד תאריך" value={filters.to} onChange={(event) => setFilter('to', event.target.value)} />
            </div>
          </div>
        )}

        {categories.length > 0 && (
          <ChoiceGroup
            label="סינון לפי קטגוריה"
            variant="scroll"
            options={[{ value: '', label: 'הכול' }, ...categories.map((name) => ({ value: name, label: name }))]}
            value={findCategory(categories, filters.category) ?? ''}
            onChange={(name) => setFilter('category', name)}
          />
        )}
      </div>

      <PageState
        loading={loading}
        error={error}
        hasData={transactions.length > 0}
        isEmpty={transactions.length === 0}
        emptyMessage="אין עדיין פעולות. אפשר להוסיף הוצאה, או לייבא דף אשראי מ-Max או מישראכרט."
        emptyActions={(
          <>
            <Button onClick={() => setForm({})}><Plus size={18} aria-hidden="true" />הוספת הוצאה</Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}><Upload size={18} aria-hidden="true" />ייבוא קובץ אשראי</Button>
          </>
        )}
      >
        {uncategorized > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-control bg-warning-soft px-card py-2 text-sm">
            <p>{uncategorized === 1 ? 'לבית עסק אחד אין קטגוריה' : `ל-${uncategorized} בתי עסק אין קטגוריה`}</p>
            <Button size="sm" variant="outline" onClick={() => setCategorizeOpen(true)}><Tags size={16} aria-hidden="true" />סיווג מהיר</Button>
          </div>
        )}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b px-card py-3 text-sm text-muted-foreground">
            <p>
              {rows.length === 1 ? 'פעולה אחת' : `${rows.length} פעולות`}
              {' · '}הוצאות <Money agorot={totals.totalExpense} fractionDigits={0} className="font-semibold text-foreground" />
              {' · '}הכנסות <Money agorot={totals.totalIncome} fractionDigits={0} className="font-semibold text-income" />
            </p>
            <div className="flex items-center gap-3">
              <span role="status">{allMonths && 'תוצאות מכל החודשים'}</span>
              {hasActiveFilter(filters) && <Button size="sm" variant="ghost" className="text-primary" onClick={clearFilters}>ניקוי הסינון</Button>}
            </div>
          </div>

          {rows.length === 0 ? (
            <StateMessage icon={allMonths ? SearchX : CalendarX} compact>
              <p className="px-card text-muted-foreground">
                {allMonths && 'לא נמצאו תוצאות'}
                {!allMonths && (filters.category
                  ? <>אין פעולות בקטגוריה <Bidi>{filters.category}</Bidi> ב{formatMonth(month)}</>
                  : `אין פעולות ב${formatMonth(month)}`)}
              </p>
            </StateMessage>
          ) : (
            <>
              {/* Next to the sidebar a table only has room for the names from lg up, and for the card from xl. */}
              <ul className="divide-y lg:hidden">
                {drawn.map((tx) => <TransactionRow key={tx.id} tx={tx} variant="card" year={year} onEdit={edit} />)}
              </ul>
              <table className="hidden w-full table-fixed border-collapse text-sm lg:table">
                <thead>
                  <tr className="border-b text-start text-xs text-muted-foreground">
                    <th scope="col" className="w-28 px-3 py-2 text-start font-medium">תאריך רכישה</th>
                    <th scope="col" className="px-3 py-2 text-start font-medium">בית עסק או תיאור</th>
                    <th scope="col" className="w-[24%] px-3 py-2 text-start font-medium">קטגוריה</th>
                    <th scope="col" className="hidden w-24 px-3 py-2 text-start font-medium xl:table-cell">כרטיס</th>
                    <th scope="col" className="w-32 px-3 py-2 text-start font-medium">סכום</th>
                    <th scope="col" className="w-24"><span className="sr-only">עריכה ומחיקה</span></th>
                  </tr>
                </thead>
                <tbody>
                  {drawn.map((tx) => (
                    <TransactionRow key={tx.id} tx={tx} variant="table" year={year} onEdit={edit} onDelete={deleteTransaction} />
                  ))}
                </tbody>
              </table>
              {rows.length > drawn.length && (
                <div className="border-t p-3 text-center">
                  <Button variant="ghost" className="text-primary" onClick={() => setLimit(limit + ROWS_AT_A_TIME)}>
                    הצגת עוד ({rows.length - drawn.length})
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>
      </PageState>

      <TransactionDialog open={Boolean(form)} onOpenChange={() => setForm(null)} transaction={form?.transaction} />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        uncategorized={uncategorized}
        onCategorize={() => { setImportOpen(false); setCategorizeOpen(true); }}
      />
      <CategorizeDialog open={categorizeOpen} onOpenChange={setCategorizeOpen} />
    </div>
  );
}
