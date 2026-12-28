// src/pages/AnalyticsPage.jsx
import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { AlertCircle, BarChart3, CalendarX, PieChart as PieChartIcon } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/card';
import { ChoiceGroup } from '../components/ui/choice';
import DateField from '../components/DateField';
import ExpenseBreakdown from '../components/ExpenseBreakdown';
import Money from '../components/Money';
import MonthlyTotals from '../components/MonthlyTotals';
import PageState, { StateMessage } from '../components/PageState';
import { useData } from '../contexts/DataContext';
import usePageTitle from '../hooks/usePageTitle';
import { inPeriod, monthlyTotals, periodRange } from '../lib/analytics';
import { categoryColors } from '../lib/categoryColors';
import { importedStatements } from '../lib/statements';
import { summarizeTransactions } from '../lib/summaries';
import { cn } from '../lib/utils';

const PERIODS = [
  { value: 'month', label: 'החודש' },
  { value: 'quarter', label: '3 חודשים' },
  { value: 'half', label: '6 חודשים' },
  { value: 'year', label: 'השנה' },
  { value: 'all', label: 'הכול' },
  { value: 'custom', label: 'טווח אחר' },
];

export default function AnalyticsPage() {
  usePageTitle('ניתוח נתונים');
  const { transactions, loading, error } = useData();
  const today = dayjs().format('YYYY-MM-DD');
  const [period, setPeriod] = useState('half');
  const [customRange, setCustomRange] = useState(null);
  const { from, to } = period === 'custom' ? customRange : periodRange(period, today);

  const shown = useMemo(() => inPeriod(transactions, { from, to }), [transactions, from, to]);
  const { expensesByCategory, totalIncome, totalExpense } = useMemo(() => summarizeTransactions(shown), [shown]);
  const statements = useMemo(() => importedStatements(transactions, today), [transactions, today]);
  const months = useMemo(() => monthlyTotals(shown, statements, { from, to }, today), [shown, statements, from, to, today]);
  const colors = useMemo(() => categoryColors(transactions), [transactions]);
  const left = totalIncome - totalExpense;

  const choosePeriod = (value) => {
    // Another range starts from the one on the screen.
    if (value === 'custom') setCustomRange({ from, to });
    setPeriod(value);
  };

  return (
    <div className="space-y-section">
      <div className="space-y-4">
        <h1 className="text-title">ניתוח נתונים</h1>
        <ChoiceGroup label="תקופה" variant="scroll" options={PERIODS} value={period} onChange={choosePeriod} />
        {period === 'custom' && (
          <div className="grid gap-4 sm:max-w-xl sm:grid-cols-2">
            <div>
              <DateField id="analytics-from" label="מתאריך" value={from} onChange={(event) => setCustomRange({ from: event.target.value, to })} />
            </div>
            <div>
              <DateField id="analytics-to" label="עד תאריך" value={to} onChange={(event) => setCustomRange({ from, to: event.target.value })} />
            </div>
          </div>
        )}
      </div>

      <PageState
        loading={loading}
        error={error}
        hasData={transactions.length > 0}
        isEmpty={transactions.length === 0}
        emptyMessage="אין נתונים להצגה עדיין. הניתוח יופיע אחרי שיהיו פעולות."
      >
        {shown.length === 0 ? (
          <StateMessage icon={CalendarX}><p className="text-muted-foreground">אין פעולות בתקופה הזאת</p></StateMessage>
        ) : (
          <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-5">
            <Card className="p-card lg:col-span-5">
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                <Figure label={totalExpense < 0 ? 'זיכוי נטו' : 'הוצאות'} agorot={Math.abs(totalExpense)} className={totalExpense >= 0 && 'text-expense'} />
                <Figure label="הכנסות" agorot={totalIncome} className="text-income" />
                {/* Without income there is nothing to say about what is left. */}
                {totalIncome > 0 && (left < 0
                  ? <Figure label="חריגה" agorot={-left} className="text-danger" />
                  : <Figure label="נשאר" agorot={left} className="text-income" />)}
              </dl>
              {months.some(({ partial }) => partial) && (
                <p className="mt-3 text-sm text-warning">
                  <AlertCircle size={14} className="me-1.5 inline align-[-2px]" aria-hidden="true" />
                  הסכומים חלקיים: חלק מדפי האשראי עוד לא יובאו במלואם.
                </p>
              )}
            </Card>

            <Card className={months.length > 1 ? 'lg:col-span-3' : 'lg:col-span-5'}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PieChartIcon size={20} className="text-muted-foreground" aria-hidden="true" />פילוח הוצאות לפי קטגוריה
                </CardTitle>
              </CardHeader>
              <CardContent>
                {Object.values(expensesByCategory).some((value) => value !== 0) ? (
                  <ExpenseBreakdown expensesByCategory={expensesByCategory} total={totalExpense} colors={colors} />
                ) : (
                  <StateMessage icon={PieChartIcon} compact><p className="text-muted-foreground">אין הוצאות בתקופה הזאת</p></StateMessage>
                )}
              </CardContent>
            </Card>

            {months.length > 1 && (
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 size={20} className="text-muted-foreground" aria-hidden="true" />הכנסות והוצאות לפי חודש
                  </CardTitle>
                </CardHeader>
                <CardContent><MonthlyTotals months={months} /></CardContent>
              </Card>
            )}
          </div>
        )}
      </PageState>
    </div>
  );
}

function Figure({ label, agorot, className }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('text-title', className)}><Money agorot={agorot} fractionDigits={0} /></dd>
    </div>
  );
}
