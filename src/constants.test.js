import { TYPE, SOURCE, UNCATEGORIZED, CHART_COLORS, IMPORT_COLUMNS } from './constants';

describe('constants', () => {
  // These Hebrew strings are stored in Firestore documents; changing them would orphan data.
  test('stored Hebrew values are unchanged', () => {
    expect(TYPE).toEqual({ INCOME: 'הכנסה', EXPENSE: 'הוצאה' });
    expect(UNCATEGORIZED).toBe('לא מסווג');
  });

  test('sources are the identifiers already stored on imported transactions', () => {
    expect(SOURCE).toEqual({ ISRACARD: 'isracard', MAX: 'max' });
  });

  test('the chart colours are distinct tokens, the grey of the rest included', () => {
    const colours = [...CHART_COLORS.palette, CHART_COLORS.other];
    expect(new Set(colours).size).toBe(7);
    for (const colour of colours) {
      expect(colour).toMatch(/^rgb\(var\(--[\w-]+\)\)$/);
    }
  });

  test('import column maps keep the positions the parsers always used', () => {
    expect(IMPORT_COLUMNS.isracard).toEqual({
      firstDataRow: 9, headerScanRows: 6, headerScanColumns: 8, date: 0, merchant: 1, amount: 4,
    });
    expect(IMPORT_COLUMNS.max).toEqual({
      firstDataRow: 4, date: 0, merchant: 1, category: 2, amount: 5, chargeDate: 9,
    });
  });
});
