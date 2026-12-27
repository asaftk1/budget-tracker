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

// Chart colours, as hex because the chart library needs it.
export const CHART_COLORS = {
  // For categories (see lib/categoryColors). Any two can sit side by side, so every pair, the grey included,
  // was checked to stay apart also for colour-blind readers, and each has 3:1 against white. There is no
  // green and no red among them: those mean income and overspending.
  palette: ['#e4762c', '#815c0a', '#3a81f6', '#4638b6', '#c252bb', '#8d1c5f'],
  other: '#8c928c', // the categories without a colour; the de-emphasis token
  grid: '#e2e2da', // lines; the border token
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
