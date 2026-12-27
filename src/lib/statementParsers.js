// Parsers for credit-card statement sheets (Isracard and Max).
// Input is a sheet as an array of rows (XLSX.utils.sheet_to_json with header: 1).
// Output is a list of { rowIndex, transaction }; rowIndex is the row's position among the
// data rows and is used to build stable document ids. The caller adds uid and the id.
// Hebrew strings below are statement keywords or user-facing values stored on the transaction.
import { categorizeMerchant, normalizeMerchantName } from './categorize';
import { cleanAmount } from './amounts';
import { toAgorot, fromAgorot } from './money';
import { TYPE, SOURCE, IMPORT_COLUMNS } from '../constants';
import {
  getLastDayOfPreviousMonth,
  computeIsracardChargeDate,
  parseExcelDate,
  parseIsracardDate,
} from './importDates';

export const HEBREW_MONTHS = {
  'ינואר': 1, 'פברואר': 2, 'מרץ': 3, 'אפריל': 4,
  'מאי': 5, 'יוני': 6, 'יולי': 7, 'אוגוסט': 8,
  'ספטמבר': 9, 'אוקטובר': 10, 'נובמבר': 11, 'דצמבר': 12,
};

// Matches the "charged on DD.MM" line in the Isracard header.
export const ISRACARD_BILLING_REGEX = /לחיוב ב-(\d{2}\.\d{2})/;

// Note stored on transactions that still need a manual category.
export const NOTE_FILL_CATEGORY = 'השלם קטגוריה ידנית';

const noop = () => {};

// Returns the first regex match (group 1, or the whole match) found in any string cell.
export const extractBillingDate = (rows, regex) => {
  for (const row of rows) {
    for (const cell of row || []) {
      if (typeof cell !== 'string') continue;
      const m = cell.match(regex);
      if (m) return m[1] ?? m[0];
    }
  }
  return null;
};

// Warning codes passed to onWarn(code, detail):
//   'isracard-missing-header'   no "<hebrew month> <year>" cell in the first rows
//   'isracard-invalid-header'   detail: the header cell text
//   'isracard-no-posting-date'  detail: the computed charge date
//   'invalid-amount'            detail: { merchant, rawAmount }; the row is skipped
export function parseIsracardSheet(json, { merchantCategoryMap, onWarn = noop } = {}) {
  let headerCell = null;
  const cols = IMPORT_COLUMNS[SOURCE.ISRACARD];
  for (let r = 0; r < Math.min(cols.headerScanRows, json.length) && !headerCell; r++) {
    const row = json[r] || [];
    for (let c = 0; c < Math.min(cols.headerScanColumns, row.length); c++) {
      const cell = row[c];
      if (typeof cell === 'string') {
        const parts = cell.trim().split(/\s+/);
        if (parts.length >= 2 && HEBREW_MONTHS[parts[0]] && /^\d{4}$/.test(parts[1])) {
          headerCell = cell.trim();
          break;
        }
      }
    }
  }

  if (!headerCell) {
    onWarn('isracard-missing-header');
    return [];
  }

  const [hebrewMonth, yearStr] = headerCell.split(/\s+/);
  const headerMonth = HEBREW_MONTHS[hebrewMonth];
  const headerYear = parseInt(yearStr, 10);

  if (!headerMonth || !headerYear) {
    onWarn('isracard-invalid-header', headerCell);
    return [];
  }

  const billingStr = extractBillingDate(json.slice(0, cols.headerScanRows), ISRACARD_BILLING_REGEX);

  const chargeDateStr = computeIsracardChargeDate({ headerYear, headerMonth, billingStr });
  const postingDate = getLastDayOfPreviousMonth(chargeDateStr);
  if (!postingDate) {
    onWarn('isracard-no-posting-date', chargeDateStr);
    return [];
  }

  const dataRows = json.slice(cols.firstDataRow);
  const results = [];

  for (const [rowIndex, row] of dataRows.entries()) {
    const rawDate = row[cols.date];
    const rawMerchant = row[cols.merchant];
    const rawAmount = row[cols.amount];

    const looksLikeDate =
      typeof rawDate === 'string' &&
      /^\d{2}[./]\d{2}[./]\d{2,4}$/.test(rawDate.trim());

    if (!looksLikeDate) continue;

    const merchant = rawMerchant ? String(rawMerchant).trim() : '';
    const amountNum = cleanAmount(rawAmount);
    const parsedOriginalDate = parseIsracardDate(rawDate);

    if (!merchant || amountNum === null) continue;

    // The sign picks the type; the stored amount is always positive agorot.
    const amountAgorot = toAgorot(Math.abs(amountNum));
    if (amountAgorot === null) {
      onWarn('invalid-amount', { merchant, rawAmount });
      continue;
    }

    const category = categorizeMerchant(merchant, merchantCategoryMap) || '';

    results.push({
      rowIndex,
      transaction: {
        date: postingDate,
        originalDate: parsedOriginalDate || null,
        chargeDate: chargeDateStr,
        merchant,
        category,
        amount: fromAgorot(amountAgorot),
        amountAgorot,
        type: amountNum > 0 ? TYPE.EXPENSE : TYPE.INCOME,
        source: SOURCE.ISRACARD,
        ...(category ? {} : { notes: NOTE_FILL_CATEGORY }),
      },
    });
  }

  return results;
}

// Warning codes passed to onWarn(code, detail):
//   'max-no-posting-date'  detail: { rawChargeDate, parsedChargeDate, merchant }
//   'invalid-amount'       detail: { merchant, rawAmount }; the row is skipped
export function parseMaxSheet(json, { merchantCategoryMap, onWarn = noop } = {}) {
  const cols = IMPORT_COLUMNS[SOURCE.MAX];
  const dataRows = json.slice(cols.firstDataRow);
  const results = [];

  for (const [rowIndex, row] of dataRows.entries()) {
    const rawTransactionDate = row[cols.date];
    const rawMerchant = row[cols.merchant];
    const rawCategory = row[cols.category];
    const rawAmount = row[cols.amount];
    const rawChargeDate = row[cols.chargeDate];

    // Skip empty rows and rows that are not transactions.
    if (
      !rawMerchant ||
      rawAmount === undefined ||
      rawAmount === null ||
      rawAmount === '' ||
      !rawChargeDate
    ) {
      continue;
    }

    const merchant = String(rawMerchant).trim();
    // The user's own choice for this merchant wins over the category printed on the statement.
    const category = merchantCategoryMap?.get(normalizeMerchantName(merchant))
      || (typeof rawCategory === 'string' ? rawCategory.trim() : '');
    const amountNum = cleanAmount(rawAmount);
    const parsedChargeDate = parseExcelDate(rawChargeDate);
    const parsedOriginalDate = parseExcelDate(rawTransactionDate);

    if (!merchant || amountNum === null || !parsedChargeDate) {
      continue;
    }

    const postingDate = getLastDayOfPreviousMonth(parsedChargeDate);
    if (!postingDate) {
      onWarn('max-no-posting-date', { rawChargeDate, parsedChargeDate, merchant });
      continue;
    }

    // The sign picks the type; the stored amount is always positive agorot.
    const amountAgorot = toAgorot(Math.abs(amountNum));
    if (amountAgorot === null) {
      onWarn('invalid-amount', { merchant, rawAmount });
      continue;
    }

    results.push({
      rowIndex,
      transaction: {
        date: postingDate,
        originalDate: parsedOriginalDate || null,
        chargeDate: parsedChargeDate,
        merchant,
        category,
        amount: fromAgorot(amountAgorot),
        amountAgorot,
        type: amountNum > 0 ? TYPE.EXPENSE : TYPE.INCOME,
        source: SOURCE.MAX,
      },
    });
  }

  return results;
}
