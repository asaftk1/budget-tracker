import { formatMonth } from './months';

// The message shown after an import. It reports only what is counted for certain:
//   imported       rows written to Firestore
//   attempted      new rows the importer handed to the writer
//   existing       rows that were saved before, by an earlier import. They are left as they are
//   months         the months ("YYYY-MM") the new rows belong to, which may not be the one on the screen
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

  if (attempted === 0 && existing > 0) {
    tone = 'success';
    lines.push(plural(
      existing,
      'הפעולה שבקובץ כבר שמורה. לא נוספה פעולה ולא השתנה דבר.',
      `כל ${existing} הפעולות שבקובץ כבר שמורות. לא נוספו פעולות ולא השתנה דבר.`
    ));
  } else if (attempted === 0) {
    tone = 'info';
    lines.push('לא נמצאו פעולות לייבוא בקובץ.');
  } else if (imported === 0) {
    tone = 'error';
    lines.push('הייבוא נכשל: אף פעולה לא נשמרה. כדאי לבדוק את החיבור ולנסות שוב.');
  } else if (notSaved > 0) {
    tone = 'partial';
    lines.push(`הייבוא הושלם חלקית: ${importedText}, אבל ${notSaved} לא ${plural(notSaved, 'נשמרה', 'נשמרו')}.`);
    lines.push(RETRY_NOTE);
  } else {
    tone = 'success';
    const where = months.length > 0 ? ` ל${months.map(formatMonth).join(', ')}` : '';
    lines.push(`הייבוא הסתיים: ${importedText}${where}.`);
  }
  if (attempted > 0 && existing > 0) {
    lines.push(plural(existing, 'עוד פעולה אחת בקובץ כבר הייתה שמורה ונשארה כמו שהיא.', `עוד ${existing} פעולות בקובץ כבר היו שמורות ונשארו כמו שהן.`));
  }

  if (invalidAmount > 0) {
    lines.push(`${invalidAmount} ${plural(invalidAmount, 'שורה דולגה', 'שורות דולגו')} בגלל סכום לא תקין.`);
  }
  if (emptySheets > 0) {
    lines.push(`${emptySheets} ${plural(emptySheets, 'גיליון ריק דולג', 'גיליונות ריקים דולגו')}.`);
  }
  return { tone, lines };
}
