# AD #198 Demo Due Dates In The Visitor's Day - plan

Branch `198-Demo-Due-Dates-In-The-Visitors-Day`, from `main` 097ad5f. No stages. Decisions 1-3 (5 December 2026): UTC fallback, save side included, the leftover AD #132 entry removed as housekeeping.

## How the time zone reaches the server

- **Entering the demo.** `/demo` is a plain link, so its first request carries no time zone. A new visitor (no `abodeo_visitor` cookie) whose address has no `zone` parameter gets a small no-store HTML page whose inline script loads the same address again with `zone=<browser's zone>` added (`location.replace`, so Back does not return to it). It sets no cookies and records nothing, so the visitor is still new on the second request. A returning visitor, or any request with `zone` present, goes on as now. `zone` is read only if present; an empty or unknown value means UTC, so the page cannot loop.
- **The calendar put-back.** The reset already leaves the `abodeo_demo_calendar` cookie for the welcome screen's POST. Its value becomes the zone (URI-encoded) instead of `1`, so the all-day appointments are moved with the same zone the projects were. A cookie still holding `1` reads as UTC.
- **Saving the seed.** `saveSeed` sends a JSON body `{ timeZone }` from `Intl.DateTimeFormat().resolvedOptions().timeZone`. The handler reads it leniently: no body, bad JSON or an unknown zone means UTC.

The alternative, moving the projects' reset to the welcome screen's POST, was rejected: the visitor could reach the projects before it finished, and it changes more.

## Dates module (`app/account/demo-seed-dates.ts`)

- `readTimeZone(value: unknown): string`: the value if it is a string `Intl.DateTimeFormat` accepts as `timeZone`, otherwise `"UTC"`.
- `ruleForDate`, `dateFromRule`, `ruleForEvent` and `moveEvent` take a `timeZone` (default `"UTC"`, so existing behaviour and tests hold). A whole day (due date or all-day event) ends at midnight starting the next day in that zone, using the existing `zonedInstant`. Timed starts ignore it.
- Rules (weekday and count) do not depend on a zone, so seeds saved before the change need nothing.

## Callers

- `demo-seed-store.server.ts`: `save(userId, appointments, timeZone)` and `reset(userId, timeZone)`.
- `demo-sign-in.server.ts`: the bounce page; `respondWithDemoSignIn` reads the zone and passes it to `resetToSeed`; the calendar-due cookie carries it; `isCalendarDue` becomes `readCalendarDueZone` (zone, or undefined when not due).
- `account-handler.server.ts`: passes the zone through to `seed.reset`.
- `seed-handler.server.ts`: PUT reads the body's zone for `store.save`; the calendar POST passes the cookie's zone to `restoreAppointments`.
- `demo-seed-appointments.server.ts`: `restoreSeedAppointments(..., timeZone)` passes it to `moveEvent`.
- `account-client.ts`: `saveSeed` sends the zone.

## Docs

- README "Demo sign-in": `zone` joins `label` as a parameter read; the bounce; "a due date counts until the end of its day in the visitor's (or, when saving, Robin's) time zone, UTC if unknown".
- `TECH_DEBT.md`: remove this ticket's entry (main commit); remove "Duplicated calendar-date primitives" in a separate housekeeping commit.

## Tests

- Dates: Pacific/Auckland and America/Los_Angeles at an instant when their date differs from UTC's, for `ruleForDate` (today accepted, yesterday refused), `dateFromRule` (never before the zone's today, today kept), an all-day `moveEvent`, and `readTimeZone` fallbacks.
- Sign-in: new visitor without `zone` gets the page (200, no cookies, no reset); with `zone` gets the 302, reset called with the zone, and the calendar cookie carrying it; returning visitor unchanged.
- Seed handler: PUT passes the body's zone, and UTC without one; the calendar POST passes the cookie's zone.
- Client: `saveSeed` sends the zone.

## Validation

Build, typecheck, lint, tests and `npm run smoke`. In the running app: open `/demo` as a new visitor in Chrome with the time zone set to Pacific/Auckland, and to America/Los_Angeles, and check that the address gains `zone`, the welcome screen is reached, and (if the local database has a demo account and seed) the seeded due dates. Codex plan review skipped: the change is small and not ambiguous.
