import dayjs from 'dayjs';
import { monthOf } from './transactions';

// Months as "YYYY-MM" strings, which sort in calendar order.

export const currentMonth = () => dayjs().format('YYYY-MM');

export const addMonths = (month, count) => dayjs(`${month}-01`).add(count, 'month').format('YYYY-MM');

// How many months from one to the other: 1 for the next month.
export const monthsBetween = (from, to) => dayjs(`${to}-01`).diff(`${from}-01`, 'month');

const LONG = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' });

// "2026-12" -> "דצמבר 2026"
export const formatMonth = (month) => LONG.format(new Date(`${month}-01T00:00:00Z`));

// The months to choose from, newest first: every month that has transactions, this month and the one shown.
export function monthOptions(transactions, shown) {
  const months = new Set([currentMonth(), shown]);
  for (const tx of transactions) months.add(monthOf(tx));
  months.delete(null);
  return [...months].sort().reverse();
}
