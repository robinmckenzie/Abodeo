# AD #132 Share Calendar Date Primitives - plan

Branch `132-Share-Calendar-Date-Primitives`, from `main` at b24d0d3. No stages: one implementation commit, then fixes found in testing.

Codex plan review: skipped. The change is a small, behaviour-preserving move of pure functions with good unit tests, and the ticket's draft was already reviewed. The implementation review by Codex stays mandatory.

## New module: `app/calendar-date.ts`

A neutral module at the root of `app/`, beside other shared helpers such as `keyboard.ts`, as neither `projects/` nor `calendar/` (the Google Calendar code) owns it. It moves these out of `due-date.ts` unchanged, with the comments that go with them:

- `CalendarDate` type (month 0-based, as in `Date`, which settles difference 4 from the draft review).
- `isCalendarDate(value: unknown): value is string` - "YYYY-MM-DD" and a real date. Takes `unknown`, so it serves both files (difference 2).
- `readCalendarDate(date)` - into parts.
- `formatCalendarDate(parts)` - back to "YYYY-MM-DD" with padding.
- `addDays(date, days)` - calendar arithmetic in UTC.
- `toUtc(year, month, day)` and `toCalendarDate(time)` - exported too, because `due-date.ts` (`addMonths`, `findWeekday`, `listMonthWeeks`) and the wall-time code below need the same UTC conversion. `toUtc` is the one that does not read years 0-99 as 1900-1999.

A file comment says: date-only, "YYYY-MM-DD", calendar arithmetic in UTC so results do not depend on the browser's time zone; time of day and the browser's own clock belong to the callers.

## `app/projects/due-date.ts`

Keeps `monthNames`, `weekdayNames`, `findToday`, `addMonths`, `findWeekday`, `findNextFriday`, `describeDueDate`, `listMonthWeeks`, importing the primitives from `../calendar-date`. No re-exports: the callers import from where the function lives.

Callers switched to `../calendar-date` for the moved names: `due-date-picker.tsx`, `due-date-icon.tsx`, `projects.ts`, `project-changes.ts`, `tour/tour-project.ts`.

## `app/calendar/appointments-api.ts`

- Remove `dateShape`, `isRealDate`, `isDate` and `addOneDay`.
- All-day validation uses `isCalendarDate(start)` and `addDays(start, 1)`.
- `isWallTime` keeps its shape regex and hour and minute checks, and checks its date part with `isCalendarDate(value.slice(0, 10))`.
- `readWallTime` builds its time from `toUtc(year, month - 1, day)` plus hours and minutes, instead of `Date.UTC`. Needed because of decision 1: once `isWallTime` accepts year 0050, `Date.UTC` would read it as 1950 and `addOneHour` and `moveEnd` would jump 1900 years. `formatWallTime` already formats such years correctly.
- `pad`, `wallTimeShape`, `formatWallTime`, `addOneHour`, `moveEnd`, `formatLocalWallTime` stay.

## Tests

- New `app/calendar-date.test.ts`, taking over the `isCalendarDate` and `addDays` tests from `due-date.test.ts` and the `isDate` and `addOneDay` ones from `appointments-api.test.ts`, and covering: leap days (2028-02-29 accepted, 2027-02-29 and 2100-02-29 rejected, 2000-02-29 accepted), month and year ends both ways, rejected shapes (short parts, extra text, wall times, non-strings), impossible dates (month 00 and 13, day 00 and 32, 30 February), years 0000-0099 accepted and moved across their own year end, `readCalendarDate`/`formatCalendarDate` round trip with padding, and `addDays` unaffected by the browser's time zone (`TZ` switched as in the due-date test).
- `due-date.test.ts`: keeps its time zone test for `describeDueDate` and `listMonthWeeks`; the `addDays` line there moves to the new test.
- `appointments-api.test.ts`: `isWallTime` gains a 0050 case (decision 1) and a 30 February case.

## Out of scope

- `project-appointments.tsx` local-clock helpers (`pad`, `formatLocalDate`, `readDate`), by decision 2.
- `app/account/demo-seed-dates.ts` has its own `addDays`; it is in neither named file, and AD #198 Demo Due Dates is about that file.
- No change to saved data: due dates stay "YYYY-MM-DD".

## Validation

- `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run smoke` once before the commit.
- No visible change, so no separate browser check beyond the smoke suite.
- `git grep` that no `Date.UTC(` remains in `appointments-api.ts` and no copy of the moved functions remains in either file.

## Changes during implementation

- Robin asked for the year-0050 tests of `addOneHour`, `moveEnd` and an all-day start to be removed, as a rare case outside the prototype scope. The `readWallTime` change stays.
