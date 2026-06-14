import {
  addDaysToLocalDateInput,
  getLocalDateRangeForApi,
  getLocalDayRangeForApi,
  getLocalWeekRangeForDateInput,
  parseLocalDateTimeInputValue,
  toLocalDateTimeInputValue,
} from '@/lib/date-time';

describe('date-time helpers', () => {
  it('builds UTC API ranges from local calendar dates without mutating the chosen date', () => {
    const range = getLocalDayRangeForApi('2026-06-24');

    expect(new Date(range.start).toISOString()).toBe(range.start);
    expect(new Date(range.end).toISOString()).toBe(range.end);
    expect(new Date(range.end).getTime() - new Date(range.start).getTime()).toBe(86_400_000);
  });

  it('normalizes local week ranges to Monday start and exclusive next-Monday end', () => {
    expect(getLocalWeekRangeForDateInput('2026-06-24')).toEqual({
      startDate: '2026-06-22',
      endDate: '2026-06-29',
    });

    expect(getLocalWeekRangeForDateInput('2026-06-28')).toEqual({
      startDate: '2026-06-22',
      endDate: '2026-06-29',
    });
  });

  it('round-trips datetime-local values through Date objects for UTC storage', () => {
    const localInput = '2026-06-24T09:30';
    const parsed = parseLocalDateTimeInputValue(localInput);

    expect(toLocalDateTimeInputValue(parsed)).toBe(localInput);
    expect(parsed.toISOString()).toMatch(/^2026-06-/);
  });

  it('rejects invalid date ranges and impossible dates before API calls', () => {
    expect(() => getLocalDateRangeForApi('2026-06-25', '2026-06-24')).toThrow(
      'End date must be later than start date.',
    );
    expect(() => addDaysToLocalDateInput('2026-02-31', 1)).toThrow(
      'Date must be a real calendar date.',
    );
    expect(() => parseLocalDateTimeInputValue('2026-06-24T99:99')).toThrow(
      'date-time',
    );
  });
});