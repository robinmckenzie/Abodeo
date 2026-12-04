// A project's due date: a calendar date with no time of day, saved as
// "YYYY-MM-DD". Its weekday is worked out in UTC, so that the same saved date
// shows the same day in every time zone.
import {
  addDays,
  formatCalendarDate,
  readCalendarDate,
  toCalendarDate,
  toUtc,
} from "../calendar-date";

export const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

// Monday first, as the calendar's weeks start on Monday.
export const weekdayNames = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

// Today in the browser's own time zone, as the user sees it.
export function findToday(now = new Date()) {
  return formatCalendarDate({
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate(),
  });
}

// The same day of another month, or that month's last day if it is shorter.
export function addMonths(date: string, months: number) {
  const { year, month, day } = readCalendarDate(date);
  const target = toCalendarDate(toUtc(year, month + months, 1));
  const length = toCalendarDate(toUtc(year, month + months + 1, 0)).day;
  return formatCalendarDate({ ...target, day: Math.min(day, length) });
}

export function findWeekday(date: string) {
  const { year, month, day } = readCalendarDate(date);
  return weekdayNames[(new Date(toUtc(year, month, day)).getUTCDay() + 6) % 7];
}

// The first Friday after the date, never the date itself: on a Friday, the
// Friday a week later.
export function findNextFriday(date: string) {
  const days = (4 - weekdayNames.indexOf(findWeekday(date)) + 7) % 7 || 7;
  return addDays(date, days);
}

// Such as "Friday 16 October 2026".
export function describeDueDate(date: string) {
  const { year, month, day } = readCalendarDate(date);
  return `${findWeekday(date)} ${day} ${monthNames[month]} ${year}`;
}

// The month's dates in weeks from Monday, with null for the days before the
// 1st and after the last day.
export function listMonthWeeks(year: number, month: number) {
  const first = formatCalendarDate({ year, month, day: 1 });
  const leading = weekdayNames.indexOf(findWeekday(first));
  const length = new Date(toUtc(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(leading).fill(null);
  for (let day = 1; day <= length; day++) {
    cells.push(formatCalendarDate({ year, month, day }));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
