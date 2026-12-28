import { useMemo } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import Bidi from './Bidi';
import Money, { displayMoney } from './Money';
import { categoryKey } from '../lib/categories';
import { rankCategories } from '../lib/summaries';
import { formatShare } from '../lib/utils';
import { CHART_COLORS } from '../constants';

// Expense breakdown: a ring with the total in the middle, and a list of every category with its full name,
// amount, share and bar, so colour is never the only way to read it.
//   expensesByCategory: { [category]: agorot }, as summarizeTransactions returns it
//   total:              the expense total in agorot, shown in the middle
//   colors:             what categoryColors returns. The categories without a colour share one grey slice
// Categories in credit (refunds above what was spent) are listed at the end without a slice or a share.
export default function ExpenseBreakdown({ expensesByCategory, total, colors }) {
  const { spent, credited, slices, whole } = useMemo(() => {
    const ranked = rankCategories(expensesByCategory);
    const rows = ranked.spent.map((row) => ({ ...row, color: colors.get(categoryKey(row.name)) ?? CHART_COLORS.other }));
    const sum = (list) => list.reduce((agorot, { value }) => agorot + value, 0);
    const rest = rows.filter(({ color }) => color === CHART_COLORS.other);
    return {
      spent: rows,
      credited: ranked.credited,
      whole: sum(rows),
      slices: [
        ...rows.filter((row) => !rest.includes(row)),
        ...(rest.length > 0 ? [{ name: 'כל השאר', value: sum(rest), color: CHART_COLORS.other }] : []),
      ],
    };
  }, [expensesByCategory, colors]);

  return (
    <div className="flex flex-col gap-8 xl:flex-row xl:items-start">
      {/* The list next to it carries the same information, so the picture is hidden from screen readers. */}
      {slices.length > 0 && (
        <div className="relative mx-auto h-56 w-56 shrink-0 xl:mx-0" dir="ltr" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={slices} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" stroke="rgb(var(--card))" strokeWidth={2} isAnimationActive={false}>
                {slices.map(({ name, color }) => <Cell key={name} fill={color} />)}
              </Pie>
              <Tooltip
                formatter={(value, name, props) => [`${displayMoney(value, { fractionDigits: 0 })} · ${formatShare(value, whole)}`, props.payload.name]}
                contentStyle={{ direction: 'rtl', borderRadius: 12, borderColor: CHART_COLORS.grid, backgroundColor: 'rgb(var(--card))' }}
                itemStyle={{ color: 'rgb(var(--foreground))' }}
                isAnimationActive={false}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xs text-muted-foreground">סה״כ הוצאות</span>
            <Money agorot={total} fractionDigits={0} className="text-lg font-bold text-expense" />
          </div>
        </div>
      )}

      <ul className="min-w-0 flex-1 space-y-3">
        {spent.map(({ name, value, color }) => (
          <li key={name} className="flex items-start gap-3 text-sm">
            <span className="mt-1 size-3 shrink-0 rounded-sm" style={{ backgroundColor: color }} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <Bidi className="min-w-0 break-words">{name}</Bidi>
                <span className="shrink-0 text-muted-foreground">
                  <Money agorot={value} fractionDigits={0} className="font-semibold text-foreground" />
                  {' · '}
                  <span dir="ltr" className="inline-block tabular-nums">{formatShare(value, whole)}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${(value / whole) * 100}%`, backgroundColor: color }} />
              </div>
            </div>
          </li>
        ))}
        {credited.map(({ name, value }) => (
          <li key={name} className="flex items-baseline justify-between gap-3 text-sm">
            <Bidi className="min-w-0 break-words">{name}</Bidi>
            <span className="shrink-0 text-muted-foreground">זיכוי נטו <Money agorot={value} prefix="+" fractionDigits={0} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
