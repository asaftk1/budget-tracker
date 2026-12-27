import dayjs from 'dayjs';
import { monthOf } from './transactions';

// Months as "YYYY-MM" strings, which sort in calendar order.

export const currentMonth = () => dayjs().format('YYYY-MM');

// Plain arithmetic rather than dayjs: these run for every transaction, several times on every change.
const toNumber = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
const pad = (number, length) => String(number).padStart(length, '0');

export function addMonths(month, count) {
  const number = toNumber(month) + count;
  return `${pad(Math.floor(number / 12), 4)}-${pad((number % 12) + 1, 2)}`;
}

// How many months from one to the other: 1 for the next month.
export const monthsBetween = (from, to) => toNumber(to) - toNumber(from);

export const lastDayOf = (month) => `${month}-${dayjs(`${month}-01`).daysInMonth()}`; // "2026-02" -> "2026-02-28"

const LONG = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const SHORT = new Intl.DateTimeFormat('he-IL', { month: 'short', timeZone: 'UTC' });
const firstDay = (month) => new Date(`${month}-01T00:00:00Z`);

export const formatMonth = (month) => LONG.format(firstDay(month)); // "2026-12" -> "דצמבר 2026"
export const formatMonthShort = (month) => SHORT.format(firstDay(month)); // "2026-12" -> "דצמ׳"

// The months to choose from, newest first: every month that has transactions, this month and the one shown.
export function monthOptions(transactions, shown) {
  const months = new Set([currentMonth(), shown]);
  for (const tx of transactions) months.add(monthOf(tx));
  months.delete(null);
  return [...months].sort().reverse();
}
