# AD #141 Demo Activity Page - plan

Branch `141-Demo-Activity-Page`. No Stages section, so one implementation commit (plus fixes
from testing). Reads the `demo_event` table that AD #140 Demo Visit Tracking stores
(`db/demo-events.sql` v1.140.0, already in the local database and production). No new table,
column or SQL file.

## Decided by Robin (29 November 2026)

1. **Who is Robin:** Robin's own Google account. The server compares the signed-in account's
   email with a new setting, `DEMO_ACTIVITY_EMAIL`, set in Vercel and `.env.local`. Google has
   verified the email, so this is a real lock, unlike the seed control's label check (AD #138).
   The demo account never sees the page, so employers signed in to it cannot. The repository is
   public, so the address is only in the setting, never in code, tests or docs. Without the
   setting nobody can see the page.
2. **Way in:** a "Demo activity" link in the left-hand menu, shown only to Robin. The page is at
   `/demo-activity`.

## Settled without asking (scope rules and the ticket)

- Everything is shown, with no filtering or limit: Robin's own labels, `Test` and visits with
  no word or label included (prototype scope: each visit matters to Robin). All rows are read in
  one query; a few thousand rows is a small response and well inside Neon's quota.
- Read-only. Nothing is deleted or changed from the page.
- Plain and functional: the app's existing screen frame and styles, simple headings and tables,
  no new components beyond what the page needs.
- Desktop only, as for every screen.
- Rare cases (a visitor with two tabs, events with no word) are shown as they come, without
  special handling.

## What the page shows

Visitors, newest activity first. Each visitor is one random word (`visitor_word`):

- **Heading:** the word, then the labels it used in the order first seen, such as
  `pebble - Moodys, then Bob`. Events with no word are one visitor headed "No word".
- **Visits**, oldest first, so that a visitor reads as a story. A visit starts at an entry
  (`entry_new`, `entry_returning`), or at the first event after 30 minutes without any
  (provisional, in the shared module), so a visitor who comes back days later without `/demo`
  gets a new visit rather than a long one. Each visit has:
  - a summary line: start time, length, label, how it began (new visitor, returning, or "no
    entry" when it began without `/demo`), the number of clicks;
  - for each tour run in it (from `tour_start` or `tour_restart`): the furthest step reached,
    such as `step 7 of 12 (Due date)`, and how it ended: finished, skipped at step n, or "no
    ending" (the tab was closed or the visit moved on);
  - a table of every event in time order: time, what happened (such as `step 3 of 12 (Due
    date)`, `clicked button "Next"`, `opened the demo`) and the page.
- Times are in the browser's own time zone, with the date and seconds, such as
  `Sun 29 Nov 2026, 14:05:31`. The page renders the times only in the browser, after loading,
  so there is no server time zone involved.
- States: loading; "Only Robin can see this page." for anyone else (signed out, the demo account
  or any other account); "Abodeo could not load the demo activity." when the read fails; "No
  demo visits yet." when the table is empty.

## Shared module `app/account/demo-activity.ts` (browser and server, no Node or DOM)

- `DemoActivityEvent`: an event as sent to the page, with `occurredAt` as an ISO string.
- `groupDemoVisitors(events)`: the visitors, visits and tour runs above, as plain data. Pure,
  so it is tested on its own.
- `describeDemoEvent(event)`: the wording, such as `step 3 of 12 (Due date)`. The email's
  subject wording in `demo-event.server.ts` moves here and is used by both, so the page and the
  emails say the same thing. The emails do not change (their tests stay as they are).
- Paths `demoActivityPath = "/api/demo/activity"` and `demoActivityAccessPath =
  "/api/demo/activity/access"` and the response types go in `account-api.ts` beside
  `demoEventPath`.

## Server

New `app/account/demo-activity.server.ts`:

- `readDemoActivityEmail(env)`: `DEMO_ACTIVITY_EMAIL`, trimmed and lower case, or undefined.
- `canViewDemoActivity(email, allowed)`: true only when both are set and equal, ignoring case.
- `createDemoActivityStore(pool).readAll()`: `select ... from demo_event order by occurred_at,
  id`, mapped to `DemoActivityEvent`.
- `handleDemoActivityRequest(request, deps)`: GET only (405 otherwise). No session: 401. Signed
  in but not Robin: 403 `not_allowed`, with no data. Robin: 200 with the events. The read has
  the usual `accountStoreTimeout`; a failure is logged as `demo_activity_failed` and answered
  503. `Cache-Control: no-store`, as `respondWithJson` already does.
- `handleDemoActivityAccessRequest`: GET gives `{ canView }` for the signed-in account, false
  when signed out, so the menu can decide without loading the events.

In `account-handler.server.ts`: the runtime gains `readSessionEmail` (from the same
`auth.api.getSession`, which already returns the user's email) and the allowed email; the two
paths are routed like the others. `isDemoEventPath`-style checks so that
`/api/demo/activity/access` is not mistaken for the events.

## Browser

- `app/routes/demo-activity.tsx`, inside the app layout (`routes.ts`), title "Demo activity -
  Abodeo". Loads `/api/demo/activity` once the account is known, like the Bin, and again when
  the account changes. A small client function in `account-client.ts`
  (`loadDemoActivity`) reads the response into ready / not allowed / unavailable.
- Menu: `AppMenu` gains an optional `canViewDemoActivity` prop; the layout asks
  `/api/demo/activity/access` once per signed-in account (as it reads the Bin count) and passes
  the answer. The link sits after Bin, with a plain icon from `app/ui/icons.tsx` (a new small
  one if none fits). `MenuScreen` includes `/demo-activity`, so the link is marked current there.
- Styles in `app.css`, under the page's class: compact tables, muted times, a gap between
  visitors.

## Documentation

- README: a "Demo activity page (AD #141)" section after "Demo visit tracking": what the page
  shows, how visits are split (entry or 30 minutes), that only `DEMO_ACTIVITY_EMAIL` sees it,
  and that it must be set in Vercel (Production) and `.env.local`. Add `/api/demo/activity` and
  its access path to the list of endpoints under "How it works".
- GLOSSARY: add **Demo visit** (one visit of a visitor, as the page splits them) if the term is
  not already clear from **Demo event**.
- Robin sets `DEMO_ACTIVITY_EMAIL` in Vercel before merging; the pull request says so.

## Tests

- `demo-activity.test.ts`: grouping by word with labels in order; visits split at an entry and
  at 30 minutes; tour runs with finished, skipped and no ending; restart starts a new run; the
  furthest step with Back; events with no word; visitors newest first.
- `demo-activity.server.test.ts`: 401 signed out, 403 for another account and for the demo
  account, 403 for everyone when the setting is missing, 200 with events for Robin (email case
  ignored), 405, 503 on a failed read; the access endpoint's true and false.
- `account-handler.server.test.ts`: the two paths are routed.
- `app-menu` / `app-layout` tests: the link shows only when `canView` is true.
- `demo-activity.tsx` route test: the not-allowed, empty and ready states, with a visit's
  summary and events rendered.
- Existing `demo-event.server` email tests unchanged, guarding the wording move.

## Validation

- `npm run build`, `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=2` (three tour
  tests time out on this laptop with the default workers, unrelated to this change).
- Browser check against the local database, which holds the `Test` and `RobinClickTest`
  visits. Headless Chrome cannot sign in with Google, but `/demo` signs it in to the demo
  account. So: one run with the dev server's `DEMO_ACTIVITY_EMAIL` set, for that run only, to
  the demo account's address, to check that the menu link shows and the page lists the visitors
  with their steps, endings and clicks; a second run with the setting back to Robin's address
  (or unset), to check the demo account sees no link and `/demo-activity` says only Robin can see
  it. Signed out likewise, and curl of `/api/demo/activity` without a session gives 401.
  Robin's own account is left for Robin to check by hand in pull request testing, and the
  summary says so.

## Reviews

- Plan review skipped: the change is a read-only page over an existing table, with the access
  rule decided by Robin.
- The mandatory implementation review runs after the commit.

## Changes from the plan during implementation

- `vite.config.ts`: `DEMO_ACTIVITY_EMAIL` added to the settings the development server passes on
  from `.env.local`, without which the local setting is never read. Not in the plan.
- The events table has fixed column widths (time and page), so that the columns line up from
  one visit to the next, found in the browser check.
- GLOSSARY: **Demo visit** added.

## Implementation review

Codex, one round, on commit d322b9e: no functional issue, two low findings, both fixed in a
further commit.

1. The planned route test for the empty state was missing. Added.
2. The README's "How it works" list left out `/api/demo/activity/access`. Added.

No findings left open. No second round: neither fix changes the app's behaviour.
