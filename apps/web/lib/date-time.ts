const DATE_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function pad2(value: number) {
  return String(value).padStart(2, '0');
}

function assertValidDate(date: Date, label: string) {
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} is not a valid date.`);
  }
}

export function getLocalDateInputValue(date = new Date()) {
  assertValidDate(date, 'date');

  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());

  return `${year}-${month}-${day}`;
}

export function parseLocalDateInput(dateInput: string) {
  if (!DATE_INPUT_PATTERN.test(dateInput)) {
    throw new Error('Date must use YYYY-MM-DD format.');
  }

  const date = new Date(`${dateInput}T00:00:00`);
  assertValidDate(date, 'date');

  if (getLocalDateInputValue(date) !== dateInput) {
    throw new Error('Date must be a real calendar date.');
  }

  return date;
}

export function addDaysToLocalDateInput(dateInput: string, days: number) {
  const date = parseLocalDateInput(dateInput);
  date.setDate(date.getDate() + days);

  return getLocalDateInputValue(date);
}

export function getLocalWeekRangeForDateInput(dateInput: string) {
  const date = parseLocalDateInput(dateInput);
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(date.getDate() + mondayOffset);

  return {
    startDate: getLocalDateInputValue(monday),
    endDate: addDaysToLocalDateInput(getLocalDateInputValue(monday), 7),
  };
}

export function toLocalDateTimeInputValue(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  assertValidDate(date, 'date-time');

  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function parseLocalDateTimeInputValue(value: string) {
  if (!DATE_TIME_INPUT_PATTERN.test(value)) {
    throw new Error('Date-time must use YYYY-MM-DDTHH:mm format.');
  }

  const date = new Date(value);
  assertValidDate(date, 'date-time');

  if (toLocalDateTimeInputValue(date) !== value) {
    throw new Error('Date-time must be a real local calendar time.');
  }

  return date;
}

export function formatLocalDateTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  assertValidDate(date, 'date-time');

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatLocalTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  assertValidDate(date, 'time');

  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatLocalDateLabel(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  assertValidDate(date, 'date');

  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function getLocalDayRangeForApi(dateInput: string) {
  const start = parseLocalDateInput(dateInput);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

export function getLocalDateRangeForApi(startDateInput: string, endDateInput: string) {
  const start = parseLocalDateInput(startDateInput);
  const end = parseLocalDateInput(endDateInput);

  if (end <= start) {
    throw new Error('End date must be later than start date.');
  }

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

export function getLocalDateInputForIso(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  assertValidDate(date, 'date');

  return getLocalDateInputValue(date);
}

export function getBrowserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function getBrowserTimeZoneOffsetMinutes() {
  return new Date().getTimezoneOffset();
}