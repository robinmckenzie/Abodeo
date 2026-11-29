# AD #140 Demo Visit Tracking - plan

Branch `140-Demo-Visit-Tracking`, worktree `C:\dev\Abodeo-140`. No Stages section, so one
implementation commit (plus fixes from testing). Builds on AD #94 Log Visits Before Sign-In
(site visits, Resend email), AD #51 Label Account Usage (label cookie) and AD #138 Demo Entry And
Seed (visitor word cookie, `/demo`). Records the steps of the tour from AD #139 Demo Tour and its
children (#159, #160, #161). AD #141 Demo Activity Page reads what this ticket stores.

## Settled without asking (scope rules and the tour as built)

- The tour has 12 steps, not 6 (#160, #161). Subjects use the real count and each step's
  existing `name` in `tour-steps.ts`, such as "step 3 of 12 (Due date)".
- Esc ends the tour like "Skip tour" and is recorded as a skip at that step.
- Robin's ignored labels (`VISIT_ALERT_IGNORE_LABELS`) are recorded like any other, but send no
  email. Any other label, such as "Test", sends the real emails.
- Only the visitor's own clicks are recorded: the tour's simulated clicks (`element.click()` in
  `tour-project.ts`) have `isTrusted` false and are left out.
- A visitor who closes the tab mid-tour has no ending recorded. The last step reached shows how
  far they got. Not handled further (rare case).
- No privacy page change: privacy notices are out of scope (prototype scope).
- No cap on demo emails, as the ticket says. Quota note under "Costs" below.

## What is stored

New table `demo_event` in a new file `db/demo-events.sql`, `-- Version: v1.140.0`, safe to run
again (`create table if not exists`). One row per event, so #141 reads one table in time order.

| column | type | notes |
| --- | --- | --- |
| `id` | bigint identity | |
| `occurred_at` | timestamptz, default `clock_timestamp()` | server's time |
| `label` | text <= 30 | the label cookie, as every usage record |
| `visitor_word` | text <= 30 | the AD #138 random word ("original random word") |
| `kind` | text, check in list | `entry_new`, `entry_returning`, `tour_start`, `tour_restart`, `step`, `tour_finished`, `tour_skipped`, `click` |
| `step_number` | int null | for `step` and `tour_skipped` (1-based) |
| `step_count` | int null | the tour's length at the time |
| `step_name` | text <= 50 | `''` when not a step |
| `page` | text <= 200 | path and query, such as `/dashboard` or `/?demo` |
| `target` | text <= 200 | for `click`: what was clicked, such as `button "Next"` |

Index on `(visitor_word, occurred_at)` for #141's grouping. README: a "Demo visit tracking
(AD #140)" section saying what is kept, that `db/demo-events.sql` v1.140.0 must be run in Neon
for each account store before deploying, and a query listing the latest events. GLOSSARY: add
**Demo event**.

## Server

New module `app/account/demo-event.server.ts`:

- `DemoEvent` type and `readDemoEvent(body)`: accepts only the known kinds and fields, trims and
  shortens strings; anything else is a 400. Label and word come from the request's cookies
  (`readLabel`, `readVisitorWord`), never from the body.
- `createDemoEventStore(pool).record(event)`: one insert.
- `formatDemoAlert(event, place)`: subject `Abodeo demo - <label> - <what>`, where `<what>` is:
  - `opened the demo` / `came back to the demo` (entry, new or returning)
  - `started the tour` / `restarted the tour`
  - `step 3 of 12 (Due date)`
  - `finished the tour`
  - `skipped the tour at step 3 of 12 (Due date)`

  Body, readable on its own: one sentence saying what happened, then Label, Visitor word, Place
  (city and country from the Vercel headers, or unknown) and Time (UTC), as the AD #94 email.
  Clicks send no email.
- `handleDemoEventRequest(request, deps)`: POST, JSON content type (as the site visit), records
  the event, then emails it unless it is a click, alerts are not configured or the label is
  ignored. A failed or slow write or email is logged and lost; the browser never waits for it.

Path `/api/demo/event` in `account-api.ts`, routed in `account-handler.server.ts` beside the
site visit, no sign-in needed (as the site visit). The runtime gets the store.

`visit-alert.server.ts`: split the Resend call out of `sendVisitAlert` into `sendEmail(settings,
{ subject, text })`, used by both emails. On a 429 rate-limit response from Resend it waits for
the time Resend gives in `retry-after` (capped at a few seconds) and tries once more, because a
visitor pressing Next quickly, or start and step 1 together, can exceed Resend's rate limit (10
requests per second per team by default, per Resend's docs). A 429 for exhausted daily or
monthly quota is not retried; it is logged and the email lost.

## Entry (see decision 1)

Recommended: `/demo` adds a short-lived cookie `abodeo_demo_entry=new|returning` (Path
`/api/visit`, 10 minutes, HttpOnly), as it already does for `abodeo_demo_calendar`. The page it
lands on already reports a site visit (AD #94, once per tab). When the site visit handler sees
the cookie, it records the site visit with `emailed` false (so no AD #94 email), records an
`entry_new` or `entry_returning` demo event, sends the demo entry email, and clears the cookie.
`/demo` itself does no more work and is not slowed down.

## Tour (browser)

- `startTour` in `tour.ts` gets an optional `report(event)` callback, called on:
  - every step shown, whether by Next, Back or a clickable control: `step` with its number,
    count and name (see decision 2);
  - Done on the last step: `tour_finished`;
  - "Skip tour" or Esc: `tour_skipped` with the step it was on.

  `end()` is split so that Done and Skip report differently. `onEnd` is unchanged.
- `useTour` passes it through. `dashboard.tsx` reports `tour_start` or `tour_restart` when the
  tour goes to `running`. The request (`startTour` or `restartTour`) is cleared from navigation
  state straight away, and a restart first waits for the project to be deleted, so the run keeps
  its own start or restart flag, set when the request arrives, until it reports it. Each path
  reports exactly one event.
- `reportDemoEvent(event)` in `account-client.ts`: POST with `keepalive`, failure dropped, as
  `reportVisit`. The current path and query go in `page`.

## Clicks (browser)

- New `app/account/demo-clicks.ts`: `describeClickTarget(element)` gives what was clicked: the
  nearest button, link, field, option or `[role]` element, named by `aria-label`, its label, its
  trimmed text or, failing those, the `alt` text of an image inside it (up to 80 characters), as `button "Next"`, `link "Get Started"`, `field
  "Title"`; otherwise the tag, such as `div`. A click on the tour's dimmed page is
  `tour overlay`.
- New `use-demo-clicks.ts`: a window `click` listener in the capture phase, so clicks the page
  stops are still seen, recording trusted clicks only, each sent at once as a `click` event.
  - In `app-layout.tsx`, active while signed in as the demo account (`demoAccountEmail`, as the
    app menu's Restart tour).
  - In `home.tsx`, active on the demo welcome screen (`isDemoArrival`), which is outside the
    layout, so that Get Started is recorded.

## Tests

- `demo-event.server.test.ts`: body validation; label and word from cookies, not the body; each
  subject and body, including skip naming the step; email sent for a step, none for a click, an
  ignored label or no settings; a failed email still records; a failed store gives 503 and no
  email.
- `site-visit.server.test.ts`: with the entry cookie, no AD #94 email, one demo entry event and
  email, and the cookie cleared; without it, unchanged.
- `demo-sign-in.server.test.ts`: `/demo` sets the entry cookie, `new` or `returning`.
- `visit-alert.server.test.ts`: `sendEmail` retries once on a rate-limit 429 after
  `retry-after`, not on a quota 429 or other failures.
- `tour.test.ts`: reports for each step on Next and Back, finish on Done, skip with its step on
  "Skip tour" and Esc.
- `dashboard.test.tsx` (or the tour hook's test): Take the tour reports one `tour_start`, Restart
  tour one `tour_restart`, even though the request is cleared before the tour runs.
- `demo-clicks.test.ts` also: a link whose only content is an image is named by its `alt`, as
  Get Started.
- `demo-clicks.test.ts`: target descriptions; untrusted clicks ignored; nothing recorded outside
  the demo.

## Validation

- `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`.
- Run `db/demo-events.sql` in the local database (`AUTH_DATABASE_URL`) first, never production.
- Browser check at one desktop size: `/demo?label=Test` in a fresh browser, through the tour,
  then skip at step 3 on a restart; check `demo_event` rows (entry, start, 12 steps, finish,
  restart, skip at step 3, clicks with label and word) by query, including a Get Started click
  named `link "Get Started"`.
- Emails (decision 4): checked locally in the same run, once Robin has added `RESEND_API_KEY` and
  `VISIT_ALERT_TO` to this worktree's `.env.local`. Vercel previews have no sign-in
  (`readAccountConfig` returns nothing on a preview), so `/demo` cannot run there.

## Costs

- Resend: about 15 emails for a full tour (entry, start, 12 steps, finish), more with Back. On
  Resend's free plan (from memory 100 a day and 3,000 a month, to confirm) that is about six
  full tours a day, Robin's tests included.
- Neon and Vercel: one small request and row per click and step. Negligible for a handful of
  visitors.

## Files

- New: `db/demo-events.sql`, `app/account/demo-event.server.ts` (+ test),
  `app/account/demo-clicks.ts` (+ test), `app/account/use-demo-clicks.ts`.
- Changed: `account-api.ts`, `account-client.ts`, `account-handler.server.ts`,
  `site-visit.server.ts`, `visit-alert.server.ts`, `demo-sign-in.server.ts`, `tour.ts`,
  `dashboard.tsx`, `app-layout.tsx`, `home.tsx`, their tests, `README.md`, `GLOSSARY.md`.

## Decisions for Robin

Robin decided on 28 November 2026: 1 A, 2 A, 3 B, then 4 A, which replaces 3 B. So the entry
goes through the site visit, every step shown is emailed, and emails are checked locally.
Robin chose 5 A on 29 November 2026 (see Review).

1. Where the entry is recorded and emailed. A (recommended): through the site visit the landing
   page already reports, flagged by a cookie from `/demo`; no delay, and it replaces the AD #94
   visit email for that visit so the entry is not emailed twice. Misses a second `/demo` opened
   in the same tab (rare). B: in `/demo` itself before the redirect; never missed, but the
   redirect waits for the email (usually a fraction of a second, up to 3 seconds), and the AD #94
   email still needs suppressing, by the same cookie.
2. Steps reached again by Back. A (recommended): every step shown is recorded and emailed, so a
   visitor going back is seen. B: only the first time each step is reached in a run, fewer
   emails.
3. Checking the emails. A (recommended): Robin adds `RESEND_API_KEY` and `VISIT_ALERT_TO` to this
   worktree's `.env.local` for the local check. B: check emails only on the Vercel preview
   during pull request testing.

4. Where the emails are checked, since previews cannot run `/demo`. Robin chose A on 28 November
   2026: locally, with `RESEND_API_KEY` and `VISIT_ALERT_TO` in this worktree's `.env.local`.
   This replaces 3 B. B was production after merging; C was making previews work, with their
   own database and sign-in, beyond this ticket.

## Review

Codex plan review: needed, as the plan spans a new table, emails and their limits, the site
visit handler and the tour engine. Robin asked for it to run in a new session, not the planning
session.

Codex plan review, round 1 (28 November 2026), verdict "revise before implementation". Findings
and fixes:

1. High: emails cannot be checked on a Vercel preview, as previews have no sign-in. Confirmed in
   `account-config.server.ts`. Fixed by decision 4 (check locally).
2. Medium: start and restart could not be told apart, as the request is cleared before the tour
   runs. Fixed: the run keeps its own flag; tests added.
3. Medium: Get Started would be recorded unnamed, as its name is an image's `alt`. Fixed: `alt`
   is used for naming; test and browser check added.
4. Low: the retry assumed a 2-per-second limit and a fixed wait. Fixed: honour `retry-after`,
   do not retry quota errors.

No findings left open. No second round: the fixes are local and do not change the design.

Codex implementation review, round 1 (29 November 2026), verdict "revise before merge". One
Medium finding, no High or Low:

1. Medium: concurrent reports can be stored out of order, as `occurred_at` is the insert time
   and each report is its own request (`account-client.ts` `reportDemoEvent`, `dashboard.tsx`
   start report). For example, `tour_start` stored after step 1. Fixed by decision 5 A.

Codex found nothing else in cookie handling, visit-email suppression, Resend retry and quota,
tour endings, click naming, secrets or the SQL. Lint and typecheck passed under Codex; its
sandbox could not run the tests.

5. How to keep the record in order. Robin chose A on 29 November 2026. A (recommended): a
   queue in the browser, each report waiting for the one before to finish; no SQL change and the emails arrive in
   order too, but reports lag a second or two during fast clicking (the server answers after
   the email) and the last few can be lost if the tab is closed. B: send the browser's time,
   saved in a new column and sorted by it; correct order without delay, but a new SQL version
   to run locally and in production, and emails can still arrive slightly out of order. C:
   leave it as a known limitation in the PR.

Fix (29 November 2026): `reportDemoEvent` chains each report onto the one before it, so only one
is in flight and the next is sent once it is answered or fails. The page is read when the report
is made, not when it is sent. Tests: `account-client.test.ts` (order, going on after a failure,
what is posted); the two report tests in `dashboard.test.tsx` now wait for the queued reports.
Checked: build, typecheck, lint and tests (1,269) pass; the full suite needed `--maxWorkers=2`
on the development laptop, where three tour project-step tests time out under the default
workers with or without this change. Browser check as before at `/demo?label=Test`: 37 rows,
each in the order it happened (entry, Get Started, `tour_start`, then each click before the
step it led to, `tour_finished`, Restart tour, `tour_restart`, steps 1-3, Skip tour,
`tour_skipped` at 3 of 12). The only full page load was the `/demo` redirect, before any report;
Get Started and Restart tour change page inside the browser, so the queue carries over.

No second Codex round: the fix is small and local, in one function, and does not change the
design.
