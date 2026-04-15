const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MIN_TIMEZONE_OFFSET_MINUTES = -14 * 60;
const MAX_TIMEZONE_OFFSET_MINUTES = 14 * 60;

function parseDateOnlyParts(dateStr: string) {
  if (!DATE_ONLY_PATTERN.test(dateStr)) {
    throw new Error('DATE_ONLY_INVALID');
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new Error('DATE_ONLY_INVALID');
  }

  return { year, month, day };
}

export function parseTimezoneOffsetMinutes(value: unknown) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('TIMEZONE_OFFSET_INVALID');
  }

  if (!/^-?\d+$/.test(value.trim())) {
    throw new Error('TIMEZONE_OFFSET_INVALID');
  }

  const parsed = Number.parseInt(value, 10);

  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_TIMEZONE_OFFSET_MINUTES ||
    parsed > MAX_TIMEZONE_OFFSET_MINUTES
  ) {
    throw new Error('TIMEZONE_OFFSET_INVALID');
  }

  return parsed;
}

export function getUtcDayRange(dateStr: string) {
  const { year, month, day } = parseDateOnlyParts(dateStr);
  const start = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month - 1, day + 1, 0, 0, 0, 0));

  return {
    start,
    end,
  };
}

export function getUtcDayRangeForLocalDate(
  dateStr: string,
  timezoneOffsetMinutes: number
) {
  if (
    !Number.isInteger(timezoneOffsetMinutes) ||
    timezoneOffsetMinutes < MIN_TIMEZONE_OFFSET_MINUTES ||
    timezoneOffsetMinutes > MAX_TIMEZONE_OFFSET_MINUTES
  ) {
    throw new Error('TIMEZONE_OFFSET_INVALID');
  }

  const { year, month, day } = parseDateOnlyParts(dateStr);
  const start = new Date(
    Date.UTC(year, month - 1, day, 0, 0, 0, 0) + timezoneOffsetMinutes * 60_000
  );
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  return {
    start,
    end,
  };
}