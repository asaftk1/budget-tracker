import { formatMonth } from './months';

// The message shown after an import. It reports only what is counted for certain:
//   imported       rows written to Firestore
//   attempted      rows the importer handed to the writer
//   existing       how many of the rows were saved before, by an earlier import of the same file
//   months         the months ("YYYY-MM") the rows belong to, which may not be the one on the screen
//   invalidAmount  rows the parser skipped because the amount was not valid (onWarn 'invalid-amount')
//   emptySheets    sheets ignored because they have no data rows
// Returns { tone: 'success' | 'info' | 'partial' | 'error', lines: [Hebrew strings] }.

const plural = (n, one, many) => (n === 1 ? one : many);

export const RETRY_NOTE = 'אפשר לייבא את אותו הקובץ שוב: פעולות שכבר נשמרו לא יוכפלו.';

export function buildImportReport({ imported = 0, attempted = 0, existing = 0, months = [], invalidAmount = 0, emptySheets = 0 } = {}) {
  const notSaved = attempted - imported;
  const importedText = `${imported} ${plural(imported, 'פעולה יובאה', 'פעולות יובאו')}`;
  const lines = [];
  let tone;

  if (attempted === 0) {
    tone = 'info';
    lines.push('לא נמצאו פעולות לייבוא בקובץ.');
  } else if (imported === 0) {
    tone = 'error';
    lines.push('הייבוא נכשל: אף פעולה לא נשמרה. כדאי לבדוק את החיבור ולנסות שוב.');
  } else if (notSaved > 0) {
    tone = 'partial';
    lines.push(`הייבוא הושלם חלקית: ${importedText}, אבל ${notSaved} לא ${plural(notSaved, 'נשמרה', 'נשמרו')}.`);
    lines.push(RETRY_NOTE);
  } else if (existing === imported) {
    tone = 'success';
    lines.push(plural(
      imported,
      'הפעולה שבקובץ כבר הייתה שמורה. היא עודכנה לפי הקובץ ולא הוכפלה.',
      `כל ${imported} הפעולות שבקובץ כבר היו שמורות. הן עודכנו לפי הקובץ ולא הוכפלו.`
    ));
  } else {
    tone = 'success';
    const where = months.length > 0 ? ` ל${months.map(formatMonth).join(', ')}` : '';
    lines.push(`הייבוא הסתיים: ${importedText}${where}.`);
    if (existing > 0) lines.push(`${existing} מהן כבר ${plural(existing, 'הייתה שמורה ועודכנה', 'היו שמורות ועודכנו')} לפי הקובץ.`);
  }

  if (invalidAmount > 0) {
    lines.push(`${invalidAmount} ${plural(invalidAmount, 'שורה דולגה', 'שורות דולגו')} בגלל סכום לא תקין.`);
  }
  if (emptySheets > 0) {
    lines.push(`${emptySheets} ${plural(emptySheets, 'גיליון ריק דולג', 'גיליונות ריקים דולגו')}.`);
  }
  return { tone, lines };
}
