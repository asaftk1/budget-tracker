import { buildImportReport, RETRY_NOTE } from './importReport';

const text = (r) => r.lines.join(' ');

describe('buildImportReport', () => {
  test('a clean import reports the row count', () => {
    const r = buildImportReport({ imported: 12, attempted: 12 });
    expect(r.tone).toBe('success');
    expect(text(r)).toContain('12 פעולות יובאו');
    expect(text(r)).not.toContain('דולג');
  });

  test('it says which months the rows went to: the list may be showing another one', () => {
    expect(text(buildImportReport({ imported: 3, attempted: 3, months: ['2026-10'] }))).toContain('3 פעולות יובאו לאוקטובר 2026.');
    expect(text(buildImportReport({ imported: 3, attempted: 3, months: ['2026-10', '2026-11'] }))).toContain('יובאו לאוקטובר 2026, נובמבר 2026.');
  });

  test('singular wording for one row', () => {
    expect(text(buildImportReport({ imported: 1, attempted: 1 }))).toContain('1 פעולה יובאה');
  });

  test('skipped rows with an invalid amount and ignored empty sheets are counted', () => {
    const r = buildImportReport({ imported: 5, attempted: 5, invalidAmount: 3, emptySheets: 2 });
    expect(r.tone).toBe('success');
    expect(text(r)).toContain('3 שורות דולגו בגלל סכום לא תקין');
    expect(text(r)).toContain('2 גיליונות ריקים דולגו');
  });

  test('nothing to import is reported as such', () => {
    const r = buildImportReport({ imported: 0, attempted: 0, invalidAmount: 4 });
    expect(r.tone).toBe('info');
    expect(text(r)).toContain('לא נמצאו פעולות לייבוא');
    expect(text(r)).toContain('4 שורות דולגו');
  });

  test('rows that were saved by an earlier import are told apart, and said to be left alone', () => {
    const some = text(buildImportReport({ imported: 7, attempted: 7, existing: 5 }));
    expect(some).toContain('7 פעולות יובאו');
    expect(some).toContain('עוד 5 פעולות בקובץ כבר היו שמורות ונשארו כמו שהן');
    const again = buildImportReport({ existing: 12 });
    expect(again.tone).toBe('success');
    expect(text(again)).toContain('כל 12 הפעולות שבקובץ כבר שמורות');
    expect(text(again)).not.toContain('יובאו');
    expect(text(buildImportReport({ existing: 1 }))).toContain('הפעולה שבקובץ כבר שמורה');
  });

  test('a partial failure says how many rows were not saved, and that trying again does not double the others', () => {
    const r = buildImportReport({ imported: 450, attempted: 700 });
    expect(r.tone).toBe('partial');
    expect(text(r)).toContain('450 פעולות יובאו');
    expect(text(r)).toContain('250 לא נשמרו');
    expect(r.lines).toContain(RETRY_NOTE);
    expect(RETRY_NOTE).toContain('לא יוכפלו');
  });

  test('when nothing was saved the import is reported as failed', () => {
    const r = buildImportReport({ imported: 0, attempted: 300 });
    expect(r.tone).toBe('error');
    expect(text(r)).toContain('אף פעולה לא נשמרה');
  });

  test('defaults describe an empty import', () => {
    expect(buildImportReport().tone).toBe('info');
  });
});
