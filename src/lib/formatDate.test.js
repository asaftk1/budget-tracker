import { formatDay, formatLongDate } from './formatDate';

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
