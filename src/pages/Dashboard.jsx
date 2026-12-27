import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { BarChart3, Clock, PieChart, Plus, Upload } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import CategoryBars from '../components/CategoryBars';
import ImportDialog from '../components/ImportDialog';
import MonthStepper from '../components/MonthStepper';
import MonthSummary from '../components/MonthSummary';
import PageState, { StateMessage } from '../components/PageState';
import RecurringCharges from '../components/RecurringCharges';
import SpendingByMonth from '../components/SpendingByMonth';
import TransactionDialog from '../components/TransactionDialog';
import TransactionRow from '../components/TransactionRow';
import { useData } from '../contexts/DataContext';
import { useMonth } from '../contexts/MonthContext';
import usePageTitle from '../hooks/usePageTitle';
import { findRecurringCharges } from '../insights/recurringCharges';
import { formatMonth } from '../lib/months';
import { monthOverview, spendingByMonth } from '../lib/monthOverview';
import { monthOf, sortByPurchaseDay } from '../lib/transactions';
import { TYPE } from '../constants';

const RECENT = 6;

// The home screen: one month at a glance. How much was spent and is left, on what, and what was bought
// last; then the months before it and what is charged every month.
export default function Dashboard() {
  usePageTitle('מסך בית');
  const { transactions, loading, error } = useData();
  const { month, setMonth } = useMonth();
  const today = dayjs().format('YYYY-MM-DD');
  // The props of the transaction form while it is open: { transaction } to edit, or defaults for a new one.
  const [form, setForm] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const overview = useMemo(() => monthOverview(transactions, month, today), [transactions, month, today]);
  const months = useMemo(() => spendingByMonth(transactions, month, today), [transactions, month, today]);
  const recurring = useMemo(() => findRecurringCharges(transactions, today), [transactions, today]);
  const recent = useMemo(
    () => sortByPurchaseDay(transactions.filter((tx) => monthOf(tx) === month), { newestFirst: true }).slice(0, RECENT),
    [transactions, month]
  );

  // Income added while looking at an earlier month belongs to that month.
  const addIncome = () => setForm({
    initialType: TYPE.INCOME,
    initialDate: month === today.slice(0, 7) ? today : dayjs(`${month}-01`).endOf('month').format('YYYY-MM-DD'),
  });

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="md:w-fit">
        <h1 className="sr-only">סיכום חודשי</h1>
        <MonthStepper transactions={transactions} />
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
        <MonthSummary month={month} today={today} overview={overview} onAddIncome={addIncome} onImport={() => setImportOpen(true)} />

        <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChart size={20} className="text-muted-foreground" aria-hidden="true" />על מה הוצאתי
              </CardTitle>
            </CardHeader>
            <CardContent>
              {overview.categories.spent.length + overview.categories.credited.length > 0 ? (
                <CategoryBars {...overview.categories} />
              ) : (
                <StateMessage icon={PieChart} compact>
                  <p className="text-muted-foreground">אין הוצאות ב{formatMonth(month)}</p>
                </StateMessage>
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2">
                  <Clock size={20} className="text-muted-foreground" aria-hidden="true" />פעולות אחרונות
                </CardTitle>
                <Link to="/transactions" className="-my-3 rounded py-3 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  לכל הפעולות
                </Link>
              </div>
            </CardHeader>
            {recent.length > 0 ? (
              <ul className="divide-y border-t">
                {recent.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} variant="card" year={month.slice(0, 4)} onEdit={(transaction) => setForm({ transaction })} />
                ))}
              </ul>
            ) : (
              <StateMessage icon={Clock} compact>
                <p className="text-muted-foreground">אין פעולות ב{formatMonth(month)}</p>
              </StateMessage>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 size={20} className="text-muted-foreground" aria-hidden="true" />הוצאות לפי חודש, ב-₪
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SpendingByMonth months={months} chosen={month} onChoose={setMonth} />
          </CardContent>
        </Card>

        <RecurringCharges charges={recurring} />
      </PageState>

      <TransactionDialog open={Boolean(form)} onOpenChange={() => setForm(null)} {...form} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
