import * as XLSX from 'xlsx';
import { parseIsracardSheet, parseMaxSheet } from './statementParsers';
import { buildTransactionId } from './transactionId';
import { SOURCE } from '../constants';

const PARSERS = { [SOURCE.ISRACARD]: parseIsracardSheet, [SOURCE.MAX]: parseMaxSheet };

// The rows of a card statement, from every sheet of the workbook, ready to be written:
//   pending      [{ id, data }]; data carries the uid, as firestore.rules requires
//   emptySheets  how many sheets had no rows
// The id is made of what the row says and of its place in the file, so importing the same file again writes
// the same documents again. Known gap: when rows move in a newer file of the same statement (new ones above
// the old), the old ones get other ids and are saved twice.
export function readStatement(workbook, { source, uid, merchantCategoryMap, onWarn }) {
  const pending = [];
  let emptySheets = 0;

  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
    if (rows.length < 2) {
      emptySheets += 1;
      continue;
    }
    for (const { rowIndex, transaction } of PARSERS[source](rows, { merchantCategoryMap, onWarn })) {
      const { date, merchant, amount } = transaction;
      pending.push({
        id: buildTransactionId({ uid, source: transaction.source, date, merchant, amount, rowKey: `${sheetName}#${rowIndex}` }),
        data: { ...transaction, uid },
      });
    }
  }
  return { pending, emptySheets };
}
