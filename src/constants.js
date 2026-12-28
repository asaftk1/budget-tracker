// Shared constants. The Hebrew values of TYPE and UNCATEGORIZED are stored in Firestore
// (transaction.type) or shown in reports, so they must not change.

// Transaction types as stored in the transactions collection.
export const TYPE = { INCOME: 'הכנסה', EXPENSE: 'הוצאה' };

// Where a transaction came from (transaction.source).
export const SOURCE = { ISRACARD: 'isracard', MAX: 'max' };
export const SOURCE_LABELS = { [SOURCE.ISRACARD]: 'ישראכרט', [SOURCE.MAX]: 'Max' };

// Label for expenses without a category in reports.
export const UNCATEGORIZED = 'לא מסווג';

// Shown next to the form after a failed write. The form keeps what was typed.
export const SAVE_FAILED_MESSAGE = 'השמירה נכשלה. בדוק/י את החיבור ונסה/י שוב.';

// Colours for charts. The values, and what they were checked for, are in index.css: they differ by theme.
export const CHART_COLORS = {
  palette: [1, 2, 3, 4, 5, 6].map((n) => `rgb(var(--chart-${n}))`), // for categories, see lib/categoryColors
  other: 'rgb(var(--de-emphasis))', // the categories without a colour
  grid: 'rgb(var(--border))',
};

// Column and row positions in the credit-card statement exports (zero-based).
export const IMPORT_COLUMNS = {
  [SOURCE.ISRACARD]: {
    firstDataRow: 9,
    headerScanRows: 6, // the month/year and billing lines are in the first rows
    headerScanColumns: 8,
    date: 0,
    merchant: 1,
    amount: 4,
  },
  [SOURCE.MAX]: {
    firstDataRow: 4, // the fourth row holds the column headers
    date: 0,
    merchant: 1,
    category: 2,
    amount: 5,
    chargeDate: 9,
  },
};
