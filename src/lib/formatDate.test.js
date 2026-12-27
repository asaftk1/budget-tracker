import { formatDay, formatDisplayDate, formatLongDate } from './formatDate';

describe('formatDisplayDate', () => {
  test('turns YYYY-MM-DD into dd/mm/yyyy', () => {
    expect(formatDisplayDate('2026-10-31')).toBe('31/10/2026');
    expect(formatDisplayDate('2025-01-05')).toBe('05/01/2025');
  });

  test('ignores a time part and does not shift the day', () => {
    expect(formatDisplayDate('2026-10-31T23:30:00')).toBe('31/10/2026');
    expect(formatDisplayDate('2026-10-31 00:00')).toBe('31/10/2026');
  });

  test('leaves other text unchanged and maps a missing value to an empty string', () => {
    expect(formatDisplayDate('31/10/2026')).toBe('31/10/2026');
    expect(formatDisplayDate('2026-10')).toBe('2026-10');
    expect(formatDisplayDate('junk')).toBe('junk');
    expect(formatDisplayDate('')).toBe('');
    expect(formatDisplayDate(undefined)).toBe('');
    expect(formatDisplayDate(null)).toBe('');
  });
});

describe('formatLongDate', () => {
  test('spells the date out in Hebrew, so the day and the month cannot be mixed up', () => {
    expect(formatLongDate('2026-04-03')).toBe('יום שישי, 3 באפריל 2026');
    expect(formatLongDate('2026-03-04')).toBe('יום רביעי, 4 במרץ 2026');
  });

  test('an empty or partial date gives an empty string', () => {
    for (const value of ['', undefined, null, '2026-04', 'abc', '2026-13-45']) expect(formatLongDate(value)).toBe('');
  });
});

describe('formatDay', () => {
  test('a short Hebrew date; the year only when it is not the expected one', () => {
    expect(formatDay('2026-11-03', '2026')).toBe('3 בנוב׳');
    expect(formatDay('2025-11-20', '2026')).toBe('20 בנוב׳ 2025');
  });
  test('a missing day gives an empty string', () => {
    expect(formatDay(null, '2026')).toBe('');
  });
});
