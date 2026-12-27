// "2026-10-31" -> "31/10/2026" for display. Works on the string, not on a Date, so the time zone
// cannot shift the day. Anything that is not YYYY-MM-DD (optionally followed by a time) comes
// back unchanged; a missing value gives an empty string.
export function formatDisplayDate(isoDate) {
  if (isoDate === null || isoDate === undefined) return '';
  const text = String(isoDate);
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(text);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}

const LONG_DATE = new Intl.DateTimeFormat('he-IL', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

// "2026-04-03" -> "יום שישי, 3 באפריל 2026". Shown next to date inputs, which the browser draws in its
// own language. Read and formatted in UTC, so the time zone cannot shift the day. Anything that is not a
// real YYYY-MM-DD date gives an empty string.
export function formatLongDate(isoDate) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? `${isoDate}T00:00:00Z` : NaN);
  return Number.isNaN(date.getTime()) ? '' : LONG_DATE.format(date);
}

const SHORT_DAY = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const SHORT_DAY_WITH_YEAR = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// "2026-11-03" -> "3 בנוב׳", and "20 בנוב׳ 2025" when the year is not the expected one ("YYYY"): an
// installment can go back to a purchase from last year.
export function formatDay(day, expectedYear) {
  if (!day) return '';
  const format = day.startsWith(expectedYear) ? SHORT_DAY : SHORT_DAY_WITH_YEAR;
  return format.format(new Date(`${day}T00:00:00Z`));
}
