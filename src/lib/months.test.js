import dayjs from 'dayjs';
import { addMonths, currentMonth, formatMonth, monthOptions, monthsBetween } from './months';

describe('months', () => {
  test('this month as YYYY-MM', () => {
    expect(currentMonth()).toBe(dayjs().format('YYYY-MM'));
  });

  test('stepping crosses the year in both directions', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-05', -3)).toBe('2026-02');
  });

  test('counts the months between two', () => {
    expect(monthsBetween('2026-11', '2026-12')).toBe(1);
    expect(monthsBetween('2025-11', '2026-02')).toBe(3);
  });

  test('is written in Hebrew whatever the browser language', () => {
    expect(formatMonth('2026-12')).toBe('דצמבר 2026');
    expect(formatMonth('2026-01')).toBe('ינואר 2026');
  });

  test('offers the months that have transactions, this month and the shown one, newest first', () => {
    const list = [{ date: '2020-03-31' }, { date: '2020-05-01' }, { date: '2020-05-30' }, { date: 'junk' }];
    expect(monthOptions(list, '2020-04')).toEqual([currentMonth(), '2020-05', '2020-04', '2020-03']);
    expect(monthOptions([], currentMonth())).toEqual([currentMonth()]);
  });
});
