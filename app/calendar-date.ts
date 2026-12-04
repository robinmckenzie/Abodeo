// A calendar date with no time of day, "YYYY-MM-DD", shared by due dates and
// appointments (AD #132 Share Calendar Date Primitives). Arithmetic is done
// in UTC, so results do not depend on the browser's time zone or daylight
// saving. Times of day and the browser's own clock belong to the callers.

// Month is 0 for January, as in Date.
export type CalendarDate = { year: number; month: number; day: number };

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const { year, month, day } = readCalendarDate(value);
  return formatCalendarDate(toCalendarDate(toUtc(year, month, day))) === value;
}

export function readCalendarDate(date: string): CalendarDate {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month: month - 1, day };
}

export function formatCalendarDate({ year, month, day }: CalendarDate) {
  return [
    String(year).padStart(4, "0"),
    String(month + 1).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

export function addDays(date: string, days: number) {
  const { year, month, day } = readCalendarDate(date);
  return formatCalendarDate(toCalendarDate(toUtc(year, month, day + days)));
}

// Unlike Date.UTC, this does not read years 0 to 99 as 1900 to 1999. Days and
// months beyond their range carry over, as in Date.
export function toUtc(year: number, month: number, day: number) {
  return new Date(0).setUTCFullYear(year, month, day);
}

export function toCalendarDate(time: number): CalendarDate {
  const date = new Date(time);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
  };
}
