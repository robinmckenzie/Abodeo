# Abodeo

Tickets are issues in this repository:
https://github.com/robinmckenzie/Abodeo/issues. Each ticket's stage is shown by
one of the labels `STUB`, `DRAFT` or `Agreed`, and is referred to outside GitHub
with the prefix `AD`, such as `AD #3`.

`AGENTS.md` holds the working instructions for agents and people, and links to
the detailed rules in `docs/agents/`.
`ARCHITECTURE.md` is a short map of how the app is built.
ChatGPT also follows the shared `CHATGPT.md` in
[project-starters](https://github.com/robinmckenzie/project-starters), which is
not copied here.

## Prerequisites

- [Node.js](https://nodejs.org/), which includes npm: version 24.15 or later in the 24 series, 22.22.2 or later in the 22 series, or 26 or later.

## Setup

```sh
npm install
```

## Commands

Run these from the repository root.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app locally at http://localhost:5173, reloading on changes. |
| `npm run build` | Builds the app for production into `build/`. |
| `npm start` | Serves the production build at http://localhost:3000 (run `npm run build` first). |
| `npm run typecheck` | Checks the TypeScript types. |
| `npm run lint` | Checks the code with ESLint. |
| `npm test` | Runs the tests once with Vitest. |
| `npm run smoke` | Runs the browser smoke checks in `smoke/` with Playwright, in the installed Chrome. Starts its own server on port 5190 and stops it afterwards. |

## Sign-in

Anyone with a Google account can sign in, from the dashboard, and set a preferred name that only
they see. A signed-in account can also create a test appointment in Google Calendar (see
[Calendar test](#calendar-test)). Sign-in is optional. Signed out, projects and tasks stay in the
browser. Signed in, the dashboard shows and saves the account's projects instead, kept on the
server, so they can be used on every device where the person signs in (see
[Projects while signed in](#projects-while-signed-in)). Settings, such as the presentation and the
tuning panels, stay in the browser either way.

### How it works

- [Better Auth](https://www.better-auth.com/) 1.7.7 runs in the app's own server code
  (`app/account/*.server.ts`). Every address under `/api` goes to the resource route
  `app/routes/api.ts`, which serves Better Auth's Google endpoints, `/api/account/status`
  (whether sign-in is configured), `/api/account/profile` (the preferred name), `/api/account/activity` (see
  [Sign-in history](#sign-in-history)), `/api/demo/activity` and
  `/api/demo/activity/access` (whether the signed-in account may see it, for the menu link; see
  [Demo activity page](#demo-activity-page-ad-141)), `/api/projects` (see
  [Projects while signed in](#projects-while-signed-in)) and the Calendar
  endpoints `/api/calendar/test-appointment`, `/api/calendar/callback`,
  `/api/calendar/connection`, `/api/calendar/appointments` and
  `/api/calendar/binned-projects` (see [Project appointments](#project-appointments)). Any
  other Better Auth endpoint gets a 404.
- Accounts, sessions and profiles are kept in a Neon Postgres database. Production uses the
  database in `DATABASE_URL`. `npm run dev` uses a separate database, `abodeo-local`, through
  `AUTH_DATABASE_URL`, and never reads `DATABASE_URL`, so local accounts never reach production.
- Starting sign-in always asks Google only for the account's identity, name and email, and the
  Calendar permission (see [Project appointments](#project-appointments)), never adding a wider
  permission given earlier, and always returns to `/dashboard`, whatever the browser sends.
  Google always asks which account to use.
  Sign-out ends Abodeo's session, not the Google one, and loads the dashboard afresh. Before
  either leaves the page, anything open is saved, and the person is asked first if something
  cannot be saved.
- The dashboard looks up the account after the page has loaded, with an 8-second limit, so a slow
  or missing database never holds it up. It looks again when the window is next used, when the
  session is due to end, and when another tab signs out.
- `public/privacy.html` is the public privacy page that Google's sign-in screen links to.

### What is stored

From Google, only the account's permanent ID (`auth_account.account_id`) and the name and email
received at the first sign-in, which later sign-ins do not refresh. Then the preferred name, if
set (`user_profile`), and one session row per signed-in browser, deleted on sign-out. Google's
tokens, the profile photo, and the IP address and browser details of a sign-in are never stored:
their columns exist because Better Auth expects them, and are always empty. Tests in
`app/account/` check this. The one exception is the demo account's Calendar refresh token, in
`demo_calendar_access` (see [Demo sign-in](#demo-sign-in-ad-138)). The Calendar test adds the ID of the account's Abodeo calendar
(`calendar_link`), once one has been made. The sign-in history adds `account_sign_in` and
`account_visit`, both with the usage label (see [Usage labels](#usage-labels)). The account's
projects and their tasks are in `project`. The images added to its projects are in
`project_image` (details, caption and sizes) and `project_image_bytes` (the files), with a task's
photos marked by `task_id`. The people its
projects can be assigned to are in `account_people`.

### Projects while signed in

AD #41 Access Projects Across Devices. The code is in `app/projects/project-*.server.ts` and
`app/projects/account-projects.ts`.

- Each project is a row of `project`, keyed by account and project id, holding the same saved form
  as the browser keeps, so a project saved by a later version is never overwritten. Whose projects
  are read or changed comes only from the session. Every request also names the account the page
  is working for, in `X-Abodeo-Account`, and is refused if it differs, so a page left open for one
  account cannot change another's after a sign-in in another tab.
- The account's projects are held only in the page's memory, never in browser storage, so signing
  out, which reloads the page, leaves none behind. Until the sign-in is known, or if it cannot be
  checked, no projects are shown, so that a signed-in person never edits the browser's by mistake.
- A save sends, for each field it changes, the value it was based on. A field changed elsewhere
  since is refused: the form says "This project was changed on another device." and offers "Use
  saved version" or "Keep mine". A change to the tasks is applied again to tasks changed
  elsewhere, unless both touch the same task or both change the order, when it is not saved and
  the saved tasks are shown.
- Opening a project loads its latest copy first, and it cannot be changed until that arrives. The
  list is loaded again when the window comes back into use, at most every 10 seconds.
- On signing in with projects of the browser's own, the dashboard moves them in by itself once the
  account's projects have loaded (AD #68), and says how many moved. Moving sends each one; the
  server adds a copy rather than replacing a different project with the same id, and sending the
  same projects again adds nothing. Each project is then removed from the browser only if it has
  not changed there since. A failed move leaves them in the browser, and is tried again from the
  notice's Try again or at the next page load while signed in.
- The welcome screen is chosen before the page loads, so while signed in the browser keeps a yes
  or no hint, `abodeo-account-has-projects`, of whether the account has projects of its own. It
  holds no project data and is removed on signing out.
- While signed in, the browser asks before the page is left while a change is still being sent or
  has failed to save. A save started as the page closes is sent so that it can finish afterwards,
  but can still be lost if the network fails then.
- Provisional limits: a request body of 256 KB, or 1 MB when moving projects in.

### People

AD #61 Manage People and AD #90 People Page Rework. The code is in `app/projects/people*.ts`, `account-people.ts`,
`use-people.ts` and `app/routes/people.tsx`.

- The application menu (the Projects and People links below the account area, shown on every
  screen with the sign-in button) has a People entry, which opens
  the People screen at `/people`. There people are added, edited, reordered and removed. A project saves
  only a person's id, so a rename changes no project. Unassigned is always the first option in
  Assigned To, and is not a person: it cannot be added, renamed or removed.
- Quick-add takes one input. Enter or Add creates a person immediately. Whole titles in the local
  dictionary (`people-quick-add.ts`) become Job Title, ignoring case and surrounding whitespace;
  everything else stays entirely in Name. Failed creation keeps the original text for retry.
- Click a person's row to expand the inline editor, or use its button from the keyboard. One
  editor opens at a time; clicking outside collapses it. Name and Job Title are side by side
  with a circular Swap control that exchanges both values together, even when one is empty.
- Name or Job Title is required. Each allows up to 40 characters; overlength text is rejected,
  never truncated. Optional Phone number (100 characters) and Email (254 characters, basic format
  validation) can be cleared. Contacts are available in the People editor.
- Valid edits save after a 500 ms pause, without closing the editor. Pending, invalid and failed
  edits stay visible on collapsed rows and are retained when switching or reordering. Retry sends
  failed edits again. Invalid edits leave saved details intact; late responses cannot replace newer
  typing. Leaving attempts valid saves, then warns before unresolved edits or quick-add text are
  lost. Reload uses the browser's native warning, which cannot wait for network saves to finish.
  An explicit Leave decision also covers the subsequent router navigation or sign-out reload;
  editing pauses during departure and protection resumes if departure fails.
- A nonblank name is trimmed, has runs of spaces joined, and is 1 to 40 characters, different from every
  other name whatever the case, and not "Unassigned". The same rules apply in the browser and on
  the server.
- The list is kept where the projects are: signed out, in the browser (`abodeo-people`); signed
  in, in the account (`account_people`, one row holding the whole list, reached through
  `/api/people`, which is read with GET and changed with POST: add, rename, details, move, remove and
  establish). A new list starts empty. A store whose projects are already assigned to Andy, Boris
  or Clement starts with those people, saved the first time it is read.
- Reading an account's list never writes. With no list saved yet, the people its projects are
  assigned to are shown, and the list is saved by the first change to it, by moving the browser's
  projects in, or once the browser has none left to move or its failed-move notice is dismissed.
- A text box below the people in Assigned To adds a person and assigns them to the open project.
- Each task in an opened project has its own person (AD #66 Assign Tasks To People), shown after
  its title and chosen from a list styled like Assigned To, with the mouse or the keyboard (Enter
  or Down opens it, Up, Down, Home and End move, Escape closes). It is saved like any other task
  change. A task starts Unassigned however it is created, and the project's own assignee never
  changes it. Tasks saved before this (project version 3) are read as Unassigned.
- Delete always asks first near the row's Delete control, including at zero projects. It says how
  many projects and tasks are assigned to the person, and then sets those projects and tasks
  to Unassigned. The server counts them (a dry run), and a removal sent with those counts changes
  nothing, and answers with the new counts, if either has changed since. Projects that cannot
  be read are left as they are, and are reported. In the browser, removal sets the projects one
  by one, so it is not atomic, and takes turns with assigning in other tabs using Web Locks where
  the browser has them.
- The server checks that a person chosen for a project or a task is in the account's list, as the write is
  made (the list row is held until then), and refuses with `unknown_assignee` otherwise, as
  happens when someone is removed on another device. The browser does the same for its own list.
  A project or task already assigned to someone no longer in the list shows as Unassigned until
  edited, and a project restored from the Bin has such people set to Unassigned.
- Moving the browser's projects in takes its list too. If the account has no list, the browser's
  becomes the account's and people carry by id. If it has one, each project's person is matched
  to the account's by name, whatever the case, and anyone without a match becomes Unassigned.
  Each task's person is matched in the same way.
  Sending the same move again after someone was renamed finds the projects already moved.
- Rolling the app back to a version before this makes projects assigned to people added since
  unreadable to it. Rolling back before AD #66 makes every project saved since unreadable to it.

### Images on projects

AD #48 Add Images To Projects. The code is in `app/projects/image-*.ts`, `images-*.ts`,
`use-project-images.ts`, `project-images.tsx` and `thumbnail.ts`.

- Only an account's own projects have images. Signed out, a project shows "Sign in to add images".
  A person adds JPEG or PNG images with the Add image button, or by dropping them on the page,
  which adds them to the open project (and says why when none is open, or the open one is new and
  not yet saved).
- AD #54 Change UX While Dropped Images Are Added. Messages about images float at the bottom
  centre (`app/ui/floating-messages.tsx`), each fading after `messageDuration` (5 s, with a 0.6 s fade),
  at most 10 at once and one more saying the rest are suppressed. While files are dragged over the
  page (`use-file-drag.ts`), the page dims outside the open project if a drop would be accepted,
  and otherwise the reason is shown once with a not-allowed cursor (including when every file dragged is
  known, by its type, not to be a JPEG or PNG). Each file being added shows a
  spinner placeholder with its name in the timeline until the image replaces it. Batches of files
  run one after another.
- A project with images shows the thumbnail of its newest one at the right of its bar. The project
  list answer carries the newest image id of each project (`latestImageIds`, one query), and the
  browser fetches those thumbnails with the same checks as any image, holding them in memory only
  (`use-bar-thumbnails.ts`). The open project's images keep its bar up to date as they change.
- Each image is a row of `project_image` (its id, type, sizes, caption and time) and two rows of
  `project_image_bytes` (the original and a thumbnail), which go with the image, the project or
  the account when any is removed. The bytes are behind `ImageBytesStore`
  (`image-bytes-store.server.ts`), so they can move to another store later, such as Vercel Blob,
  without touching the details. They are read as base64, as the driver would give bytea as hex,
  twice the size.
- A task's photo (AD #67) is an image whose `task_id` names the task; a project's own images have
  none, so images saved before stay project images. The project's list and the bar's newest image
  leave task photos out; the allowance and the server's image counts (`imageCounts`) include them.
  A task's photos are listed and added at `/api/projects/:projectId/tasks/:taskId/images` (only
  for a task in the project's saved tasks), counted with their newest at
  `/api/projects/:projectId/task-images`, and read, captioned and removed through the project's
  image paths. `DELETE` on the task's path removes the photos of a task no longer in the saved
  tasks, and refuses with `conflict` while it is there, as after Undo. Run
  `db/account-tables.sql` v1.67.0 before deploying this: without the column, the signed-in
  dashboard's project list fails.
- Signed in, a saved task's row has an Add photos button (shown with its other buttons), and once
  the task has photos, their count and the newest's thumbnail (`use-task-image-summaries.ts`, one
  request when the project opens). Choosing either, or dropping pictures on the row, opens the
  task's photos in a dialog over the project (`task-photos-dialog.tsx`), with the same timeline,
  captions and viewer as the project's images; the viewer steps only through that task's photos.
  While the dialog is open, a drop anywhere adds to that task. A drop elsewhere on the page still
  adds to the project.
- A deleted task's photos are hidden with its row. When its Undo ends unused (its time runs out,
  another task is deleted, or the project closes), `TaskList` calls `onUndoEnd` and the dashboard
  removes them, if it has any. If the browser closes first, or removing fails, they stay hidden and
  keep using allowance. The project's delete dialog counts task photos in its images.
- The browser decodes each file, draws a thumbnail (at most 100 KB, usually 20 to 40 KB) and sends
  both in one binary request, with an id it made, so that sending it again after a lost answer
  gives the same image. The server decides the type from the file's content, and checks the
  structure of both files (PNG chunk lengths and checksums, JPEG markers and ends). It does not
  decode pixels, so a hand-made request could store damaged pixel data, in its own account only.
- Provisional limits, in `images-api.ts`: 4 MiB per image, 100 KB per thumbnail, 100 MB of images
  and thumbnails per account, captions of 500 characters (counted as people count them), and 100
  images in each answer of the list. The largest request is 4,296,708 bytes, under Vercel's limit
  of 4.5 MB for a request or response, which a test checks. Uploads of one account are serialised
  by a lock on its `auth_user` row, so two at once cannot both pass the 100 MB.
- Images have no public address. Each is fetched with the same session and `X-Abodeo-Account`
  check as projects, shown from a blob URL held only in memory, and never cached (`no-store`,
  `nosniff`). Changes need a JSON or binary type and the account header, which another site
  cannot send, and a request naming another origin is refused. Photos are stored exactly as
  added, including any location data.
- A caption is saved with the caption it was based on. If another device saved a different one
  meanwhile, the saved one is kept and the page says so. Captions of different images never clash.
- Not included: sharing, live updates on other devices, offline use, editing an image, and
  images on signed-out projects.

### Sign-in history

Abodeo keeps each account's sign-ins and visits, so that Robin can see when and for how long
testers used it (AD #46 Sign-in History). There is no screen for it: Robin reads it with the query
under [Inspecting and removing an account](#inspecting-and-removing-an-account).

- Each new session, which only a sign-in makes, adds a row to `account_sign_in`, through a Better
  Auth hook. Signing out leaves it. If the row cannot be written within 3 seconds, the sign-in
  goes ahead without it and `account_history_failed` is logged.
- While signed in, the page posts to `/api/account/activity` on a click (`pointerdown`) or
  keypress, at most once a minute per tab. An idle tab sends nothing. The server extends the
  account's latest visit in `account_visit`, or starts a new one if the last activity was 10 or
  more minutes ago. Both limits are provisional defaults, in `app/account/activity-report.ts` and
  `app/account/account-history.server.ts`.
- Only the account, the server's times and the [usage label](#usage-labels) are kept, never the
  browser's clock, IP address or details. The rows are deleted with the account.
- Times are accurate to about a minute: a click within a minute of the last report is not sent, so
  a visit's last-active time can be up to a minute early, and a visit can end after 9 to 10
  minutes without activity. A visit with a single report has a length of 0.

### Usage labels

AD #51 Label Account Usage. A label is a short, self-declared name for a browser, such as a first
name, stored with every usage record so that Robin can tell who used an account, whether it is
shared or not. It is not used for access and is not shown to other users.

**Rule: every usage record, including any added in future, must store the label.** Call
`readLabel(request.headers)` from `app/account/usage-label.server.ts` where the record is made,
and store the result in a `label text not null default ''` column. It gives `""` when there is no
valid label. A record that spans a period, as a visit does, belongs to one label.

- Set it by opening the app with `?label=NAME` on any address, such as `/?label=Andrew`. Open
  `?label=PUBLIC` (any case) to clear it. The page saves it in the `abodeo_label` cookie, then
  removes `label` from the address.
- A label is 1 to 30 characters after trimming: Unicode letters, digits, space, hyphen,
  apostrophe and full stop. An invalid or empty `?label=` changes nothing, so the previous label
  stays.
- The cookie lasts a year from when it was last set, survives reloads, restarts, sign-out and
  other tabs, and is shared by everyone using that browser. It is limited to `/api` paths, so it
  reaches sign-in, including Google's return to `/api/auth/callback/google`, and the activity
  report. Page scripts can read it, as the browser sets it.
- Sign-ins store the label sent with the request that creates the session. Activity reports
  store the label sent with each report, so a change applies from the next report, up to a
  minute later.
- A visit is per account and label: people using one account at the same time under different
  labels each have their own running visit, rather than ending each other's. A lock per account
  and label stops two simultaneous first reports from both starting a visit.
- Records from before labels have an empty label. A visit begun before is continued by activity
  with no label.
- Existing databases need `db/account-tables.sql` run again, in Neon's SQL Editor for each
  database, before the new code is deployed. It adds the columns and replaces the visit index.
- If the label cannot be read or saved, the app works and the record has an empty label.

### Demo sign-in (AD #138)
- `/demo` signs in as the demo account (`abodeodemo@gmail.com`, which must have signed in with
  Google once). A new visitor (a browser with no `abodeo_visitor` cookie) is sent to the welcome
  screen at `/?demo` and reaches the projects page through Get Started, which starts the demo
  tour (AD #139) over the seeded projects once they and the people have loaded, instead of
  opening the Add project form. A reload or Back does not start it again. A returning visitor is
  sent to the projects page, without the tour. Only `?label=NAME` and `zone` (the browser's time
  zone, AD #198) are read from the address. Any other query is ignored, so the address cannot
  choose another account.
- A link cannot carry the browser's time zone, so a new visitor whose address has no `zone` is
  first given a blank page whose script opens the same address again with `zone` added (replacing
  it in the history). That page sets no cookies. An empty or unknown `zone` is UTC.
- The first `/demo` in a browser gives it a random word (cookie `abodeo_visitor`, sent to the
  whole site, as `/demo` and `/api` both read it). Sign-in, visit and site visit records store the label and the word
  (`visitor_word`). With no label in the address, the word is the label. Visits under different
  labels from one browser share a word. It works within one browser on one device.
- Run `db/visitor-word.sql` v1.138.0 in Neon for each account store before deploying: it adds
  the `visitor_word` columns, and without them sign-in and visit records fail.
- Robin saves the demo seed from the "Demo seed" section of the account panel, which shows only
  in a demo session whose label is one of `VISIT_ALERT_IGNORE_LABELS`. It saves the demo
  account's projects (not in the Bin), people and the projects' images (details and both files) as
  the seed, replacing any earlier seed. The save is refused, and the old seed kept, if an image's
  original is over 1 MiB or the images are over 4 MiB together (`maxSeedImageBytes`,
  `maxSeedTotalBytes`; provisional). The control shows when the seed was saved and what it holds
  (projects, people, images and appointments), so that a save that kept less than expected is
  seen at once.
- A new visitor (a browser with no `abodeo_visitor` cookie) opening `/demo` first resets the demo
  account to the saved seed, in one transaction: all its projects (including the Bin), images and
  people are replaced by the seed's, however the last visitor left them. A returning visitor finds
  the account as it was left. With no seed saved, nothing is reset.
- The seed also holds the appointments of its projects, copied from the demo account's Abodeo
  calendar in Google when the seed is saved, using the stored Calendar access (none are kept without
  it; a Google failure fails the save). An event still being added when the seed is saved is not
  in it, so check the appointment count the control shows.
- The seed's dates move with the day. Saving turns each project due date and each appointment
  start into a rule: a weekday and a count (`app/account/demo-seed-dates.ts`), such as "the 2nd
  Saturday whose start is still ahead". A reset works the rule out again from the new visitor's
  today, so a seeded Sunday brunch at 10:00 is the next Sunday at 10:00 whenever `/demo` is
  opened, and never a time already past. An appointment keeps its time of day and length, and one
  with a time zone is sent as wall time and zone. A due date or all-day appointment counts until
  the end of its day in the browser's time zone (AD #198): the visitor's on a reset, Robin's when
  saving. The welcome screen's calendar put-back uses the zone of the reset, kept in the
  `abodeo_demo_calendar` cookie. A save is refused (422, "a due date or an appointment has already passed") if a due date or a
  start has passed, so author dates that are still ahead on the day of saving, such as the coming
  Sunday, the coming Saturday and a date two weeks on. A seed saved before this change has no
  rules and keeps its fixed dates. No SQL change: rules are stored in the seed's JSON.
- `/demo` does not wait for Google. After a new visitor's reset it sets the cookie
  `abodeo_demo_calendar`, and the welcome screen then posts to `/api/account/seed/calendar` in
  the background. That request, for the demo account with the cookie only, deletes every event
  in the calendar, the earlier visitors' among them, adds the seed's events, and clears the
  cookie, so that going back to the welcome screen does not do it again. The calendar itself is
  kept, because Google takes about 7 seconds to make one; it is made only if the account has
  none. The request takes a little over a second (measured: 1.1 to 1.3 s with one or two events
  to delete and one to add; it was 9.5 s when the calendar was deleted and made again). A
  visitor who opens a project in that time may see appointments not yet put back. Without stored
  access the calendar is left alone. A Google failure is logged and changes nothing the visitor sees.
- Run `db/demo-seed.sql` v1.138.1 in Neon for each account store before deploying: it adds the
  `demo_seed` table, and without it the control stays hidden.
- Run `db/demo-seed-images.sql` v1.138.2 in Neon for each account store before deploying: it adds
  the `demo_seed_image` table, and without it saving the seed fails.
- Run `db/demo-seed-appointments.sql` v1.138.4 in Neon for each account store before deploying: it
  adds the `appointments` column to `demo_seed`, and without it saving the seed and `/demo` for a
  new visitor fail.
- A demo visitor is never sent to Google. Abodeo stores Calendar access for the demo account, and
  for no other: Google's refresh token, encrypted with `BETTER_AUTH_SECRET`, in the one row of
  `demo_calendar_access`. When the demo account's token cookie is missing or near its end,
  `/api/calendar/connection` and `/api/calendar/appointments` get a new access token from Google
  with it and set the usual token cookie. With stored access the account is never told to
  connect: if Google gives no token or refuses it, appointments are reported as unavailable. The
  account panel does not offer the demo account "Create test appointment", which goes to Google.
- Robin stores the access once per database, as it is encrypted with that database's secret:
  sign in with Google as the demo account, open `/demo?label=` with one of his own labels, and
  press "Store Calendar access" under "Demo calendar" in the account panel (shown with the Demo
  seed control). It posts to `/api/calendar/demo-access`, which sends the browser to Google's
  consent screen asking for offline access, and Google's return to `/api/calendar/callback` saves
  the token and shows "Calendar access is stored for the demo account." Storing again replaces
  it. To remove the access, delete the row, or withdraw the permission in the demo Google account.
- The Google app's Audience is "In production" (see Setting it up from scratch), so Google does
  not end the refresh token after 7 days, as it does in "Testing". It still ends after six months
  unused, or when the permission is withdrawn. Appointments in the demo then show as unavailable
  until Robin stores the access again.
- Run `db/demo-calendar-access.sql` v1.138.3 in Neon for each account store before deploying: it
  adds the `demo_calendar_access` table. Without it nothing is stored, and every account works as
  before.

### Visits before sign-in

AD #94 Log Visits Before Sign-In. Each browser tab that opens the app reports one visit to
`POST /api/visit`, whether or not anyone is signed in, so that Robin can see whether a shared link
was opened. The row, in `site_visit`, has the server's time, the [usage label](#usage-labels),
whether the address had `?welcome`, a bot flag, and the country and city that Vercel gives. It never
has the IP address or the user agent.

- The browser reports it, once per tab, because the label's cookie is sent only to `/api`. A
  reload or a move between pages is not another visit. Visits are not recorded on previews, with
  JavaScript off (as for most link-preview crawlers), or while the account store is down.
- An email goes to Robin through Resend for a visit that is not from a bot and either has a label
  that is not ignored, or has no label at all, with or without `?welcome`. A
  label gets an email for every visit unless `VISIT_ALERT_COOLDOWN_MINUTES` sets a cooldown for each label, and the app sends at most 20 emails an hour in all (`VISIT_ALERT_HOURLY_LIMIT` changes it).
  A failed email loses the email, not the visit.
- Nothing is sent without the settings below. In production set them in Vercel.
- A local copy (the dev server, or any server not on Vercel) sends no visit or demo email, even
  with the settings in `.env.local`, unless `VISIT_ALERT_LOCAL` is `true` (AD #201), so that
  browser checks on a local copy do not email Robin. Visits and demo events are still saved.

    | Variable | Meaning |
    | --- | --- |
    | `RESEND_API_KEY` | A Resend API key. A secret: never commit it |
    | `VISIT_ALERT_TO` | Where the email goes. With Resend's test sender, only the Resend account's own address |
    | `VISIT_ALERT_FROM` | Optional sender. Defaults to `onboarding@resend.dev` |
    | `VISIT_ALERT_IGNORE_LABELS` | Optional, comma-separated labels that never send an email, such as Robin's own |
    | `VISIT_ALERT_COOLDOWN_MINUTES` | Optional, whole minutes before a label can send another email. Defaults to 0, no cooldown |
    | `VISIT_ALERT_HOURLY_LIMIT` | Optional, most emails sent in any hour, whatever the labels. Defaults to 20 |
    | `VISIT_ALERT_LOCAL` | Local copies only, in `.env.local`. `true` lets this copy send the emails. Leave it out, so that it sends none, except while checking the emails themselves |

### Demo visit tracking (AD #140)

What each demo visitor does is kept in `demo_event`, one row per event, so that Robin can follow
up and see how far a visitor got. Each row has the server's time, the [usage label](#usage-labels),
the visitor's random word (`visitor_word`), the kind of event and the page (path and query).

- **Entry** (`entry_new`, `entry_returning`): `/demo` sets a 10-minute cookie,
  `abodeo_demo_entry`, sent only to `/api/visit`. The site visit the landing page then reports
  records the entry and sends its email instead of the visit's own, so the entry is emailed once
  and `/demo` waits for nothing. A second `/demo` opened in the same tab is not recorded, as the
  site visit is reported once per tab.
- **Tour** (`tour_start`, `tour_restart`, `step`, `tour_finished`, `tour_skipped`): every step
  shown, including steps reached again with Back, with its number, the tour's length and its
  name. Done on the last step finishes the tour. "Skip tour" and Esc skip it, at the step shown.
  A visitor who closes the tab mid-tour has no ending: the last step shows how far they got.
- **Click** (`click`): every click the visitor makes, signed in as the demo account or on the
  demo's welcome screen, named by what was clicked, such as `button "Next"`,
  `link "Get Started"` or `field "Title"`. Never what a field holds. The tour's own simulated
  clicks are left out.
- Every event but a click emails Robin through Resend, as [Visits before
  sign-in](#visits-before-sign-in) describes, with no cooldown and no hourly limit. The subject
  names the label and the event, such as "Abodeo demo - Acme - step 3 of 12 (Due date)". Labels
  in `VISIT_ALERT_IGNORE_LABELS` are recorded but send no email. Any other label, such as `Test`,
  sends the real emails. A full tour sends about 15 emails, more with Back. Several in a second can
  meet Resend's rate limit, so a refused email is tried once more after the wait Resend gives. One
  refused because the daily or monthly quota is used up is lost. A failed email loses the email,
  not the record.
- Run `db/demo-events.sql` v1.140.0 in Neon for each account store before deploying. Without the
  table nothing is recorded and no demo email is sent, though the app works.

```sql
-- Version: v1.140.0
--
-- The latest demo events, newest first.
select occurred_at, label, visitor_word, kind, step_number, step_count, step_name, page, target
from demo_event
order by occurred_at desc
limit 200;
```

### Demo activity page (AD #141)

`/demo-activity` shows Robin what each demo visitor did, from [`demo_event`](#demo-visit-tracking-ad-140).
It is read-only. Only the account whose email is `DEMO_ACTIVITY_EMAIL` can see it, and only that
account has "Demo activity" in the menu. Anyone else, signed in or not, including the demo
account, is told that only Robin can see it, and `/api/demo/activity` gives them 401 or 403 with
no events. Without the setting nobody can see it.

- **Visitors**: one per random word, the most recently active first, headed by the word and the
  labels it used in order, such as `qwertyui - Moodys, then Bob`. Events with no word are one
  visitor, "No word".
- **Visits**: oldest first. A visit starts at an entry through `/demo`, or at the first event
  after 30 minutes without any (provisional, in `app/account/demo-activity.ts`), so a visitor who
  comes back later without `/demo` has a visit of their own.
- Each visit gives its start, length, how it began (new visitor, returning, or no entry), its
  labels and its number of clicks; for each run of the tour, the furthest step and how it ended
  (finished, skipped at a step, or no ending); then every event, with its time and page.
- Times are in the browser's own time zone, with seconds. Everything is shown, Robin's own labels
  and `Test` included, read in one query each time the page opens.
- Set `DEMO_ACTIVITY_EMAIL` to Robin's Google address, the one Robin signs in with, in Vercel
  (Production) and in `.env.local`. Case does not matter. It is not a secret, but the repository
  is public, so it is kept only there.

### Calendar test

The account panel's "Create test appointment" proves that Abodeo can add appointments to Google
Calendar (AD #10 Prove Calendar Access). The code is in `app/calendar/`.

- Sign-in asks for Calendar too (see [Project appointments](#project-appointments)). This
  separate grant is used when that token is missing or ending. The button posts to
  `/api/calendar/test-appointment`, which answers with Google's address. Abodeo asks only for
  `openid` and `calendar.app.created`,
  which lets it make its own calendars and manage their events, and nothing else in the person's
  Google Calendar. Google classes it as non-sensitive. It suggests the signed-in Google account
  and asks for an online token, so Google issues no refresh token. (Only Robin's grant for the
  demo account asks for one: see [Demo sign-in](#demo-sign-in-ad-138).)
- The state and PKCE verifier are kept for 10 minutes in an `HttpOnly` cookie for `/api/calendar`
  only, encrypted with `BETTER_AUTH_SECRET`. Better Auth's tables and endpoints are not used.
- Google returns to `/api/calendar/callback`, which checks the cookie, the session and that the
  permission was ticked, refuses a Google account other than the signed-in one, and exchanges the
  code for a token. The token is never saved in the database (but for the demo account's) or
  logged. It is used for the test
  and kept for up to an hour in the cookie described under
  [Project appointments](#project-appointments).
- The appointment, "Abodeo test appointment", is at the next whole hour for 30 minutes, in a
  calendar named Abodeo. The first test makes the calendar and saves its ID in `calendar_link`.
  Later tests reuse it, or make a new one if Google answers that it cannot be found. If two tests
  run at once, only one calendar is kept.
- The callback returns to `/dashboard?calendar=` with `created`, `denied`, `wrong-account` or
  `failed`, which the dashboard shows once and removes from the address.
- The calendar cannot be found through the person's calendar list, as the permission does not
  cover it, which is why its ID is saved. Abodeo cannot tell whether the person has deleted or
  hidden it: in testing, a calendar permanently deleted in Google Calendar was still returned by
  Google and still accepted appointments, which were then not shown. Abodeo reports them as
  created.

### Project appointments

A project shows, adds, edits and deletes appointments (AD #70 Add Appointments To Projects, AD #72
Edit And Delete Appointments). They are events in
the account's Abodeo calendar in Google Calendar, and Abodeo keeps no copy. The code is in
`app/calendar/` and `app/projects/project-appointments.tsx`.

- Each event has the project's ID in a private extended property (`abodeoProject`), which only
  the client that wrote it can see, so a project lists just the events Abodeo made for it. The
  title is the event's summary and the notes its description. An all-day appointment is a single
  day (`date` fields), a timed one uses a local date-time and the browser's time zone, and the end
  defaults to an hour after the start.
- A grant keeps Google's access token for up to 55 minutes (or Google's expiry if sooner) in a
  second encrypted cookie, `abodeo_calendar_token`, `HttpOnly` and scoped to `/api/calendar`. It
  is read only if it was made for the signed-in account, is cleared at sign-out, and is never in
  the database or logs. The browser never sees it: every Google call is made by
  `/api/calendar/connection` (is the token good for more than five minutes?) and
  `/api/calendar/appointments` (list by `projectId`, add, `PUT` to edit and `DELETE` to delete,
  naming the project and event), which name the account the page works for, as the projects
  endpoints do.
- Sign-in asks Google for `calendar.app.created` on its own screens (AD #115 Open Projects Without
  Calendar Connection Interruptions). Google shows Calendar as a separate, unticked choice the
  first time; a returning person who allowed it sees no permission screen. If it is allowed,
  Google's return to `/api/auth/callback/google` sets the same token cookie, so projects list
  appointments straight away. Better Auth's `getUserInfo` is overridden only to catch the token
  for that response; the account's token columns stay empty. No refresh token is asked for.
  Declining still signs in, and a project then works as below.
- Opening a project lists its appointments. With no good token it answers `needs-grant`: an
  account that has an Abodeo calendar (has connected before) goes through Google by itself and
  returns to the project, once per page load and not straight after a refusal or failure; any
  other sees a Connect Google Calendar button. Opening the form checks the token first and goes
  through Google if it is missing or near expiry. A save with an expired token creates nothing.
- Google returns to `/dashboard?project=<id>&appointment=new&calendar=connected`, which opens the
  project (and its form) once its projects have loaded, then cleans the address.
- If Google cannot be reached, or the list cannot be read in full, the project says appointments
  cannot be shown rather than showing none.
- Clicking an appointment opens its form in its place, filled in, with Save, Cancel and Delete
  (AD #72). Opening it checks the token as Add does; after going through Google the person
  returns to the project and clicks again. Save replaces the whole event in Google (`PUT`), so it
  overwrites any change made in Google Calendar. Delete asks first. Only an event that carries the
  project's property can be changed, and the list changes only once Google has confirmed. A save
  or delete with an expired token changes nothing and says so.
- Deleting a project moves it to the Bin with its tasks, images and appointments, which stay in
  Google; the confirmation says what is kept. Restoring brings them back. Removing a project for
  good deletes its appointments from Google first, through `/api/calendar/binned-projects` (under
  `/api/calendar` because the token cookie is sent only there): `GET` counts them for Delete
  Permanently's confirmation, `DELETE` removes one project and `POST` clears every project past
  its 2 days. If any appointment cannot be deleted, the project stays in the Bin and the person is
  told. An account with no Abodeo calendar has none, so its projects are removed without Google.
  There is no other way to remove a project for good: the old `/api/projects/<id>/permanent` is
  gone, and the tour's restart uses this endpoint too.
- Expired projects are cleared once each time the dashboard loads its projects, not when the Bin
  page loads or a project is saved. If the token has ended for an account with a calendar, the
  dashboard goes through Google by itself (once per page load, not straight after a refusal or
  failure), and Google returns to `/dashboard?bin=expired&calendar=<result>`; otherwise it shows
  a Connect Google Calendar notice. Delete Permanently on the Bin page goes through Google
  if the token is missing or near expiry, and Google returns to `/bin?calendar=<result>`.

### Setting it up from scratch

Robin enters every secret value directly. None is committed, put in browser code or shown in
output. The production address is https://abodeo-kappa.vercel.app.

1. **Google Cloud Console** (no billing is needed; ignore any Upgrade prompt):
    1. Create a project named Abodeo.
    2. Google Auth Platform, Get started: app name Abodeo, a support email (everyone signing in
       sees it), audience External, a contact email.
    3. Branding: no logo, as a logo needs Google's verification.
    4. Data Access: Add or remove scopes, tick only `.../auth/userinfo.email`,
       `.../auth/userinfo.profile`, `openid` and `.../auth/calendar.app.created`, then Update,
       then Save. All four are non-sensitive.
    5. Audience: Robin's app is "In production" (published). A new app starts in Testing, where
       the demo account's stored Calendar access ends after 7 days, so publish it before
       relying on the demo. Testing allows 100 test users over the app's lifetime. Google says
       only test users can sign in, but an account not on the list did so during testing, so do
       not rely on it.
    6. Clients: create an OAuth client of type Web application, with the redirect URIs
       `https://abodeo-kappa.vercel.app/api/auth/callback/google`,
       `http://localhost:5173/api/auth/callback/google`,
       `https://abodeo-kappa.vercel.app/api/calendar/callback` and
       `http://localhost:5173/api/calendar/callback`. Its secret is shown in full only once.
    7. APIs & Services, Library: enable the Google Calendar API. Without it, every Calendar call
       fails.
2. **Neon, through Vercel** (Storage, under the project's Infrastructure): create two Neon
   databases on the free plan.
    - `abodeo`: on Connect a Project, choose the Abodeo project and the Production environment
      only, with no database branch for deployment. In the database's Settings, set Allowed
      Environments to "Production environment only" and save. The project's Settings,
      Environment Variables, should then list `DATABASE_URL` for Production only. Then click
      "← All Databases", at the top left, to go back.
    - `abodeo-local`: connect it to no environment (or Development only, if Vercel insists). Its
      connection string goes in `.env.local`. Do not use a branch of production instead, as a
      branch starts as a copy of production's accounts.
3. **Tables**: in each database's SQL Editor in Neon, replace the sample query with the contents
   of `db/account-tables.sql` and run it. It is safe to run again. The Tables view then lists
   `auth_user`, `auth_session`, `auth_account`, `auth_verification`, `user_profile`,
   `calendar_link`, `account_sign_in`, `account_visit`, `project`, `project_image`,
   `project_image_bytes` and `account_people`.
4. **Variables**:

    | Variable | Production (Vercel) | `.env.local` |
    | --- | --- | --- |
    | `GOOGLE_CLIENT_ID` | from the OAuth client | the same |
    | `GOOGLE_CLIENT_SECRET` | from the OAuth client | the same |
    | `BETTER_AUTH_SECRET` | its own random value | a different random value |
    | `BETTER_AUTH_URL` | `https://abodeo-kappa.vercel.app` | `http://localhost:5173` |
    | `DATABASE_URL` | set by the Neon connection | never set |
    | `AUTH_DATABASE_URL` | not set | `abodeo-local`'s connection string |

    In PowerShell, `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" | Set-Clipboard`
    puts a new secret on the clipboard without showing it. Restart
    `npm run dev` after changing `.env.local`. Sign-in works locally only at
    http://localhost:5173, the address registered with Google.
5. **Publishing the Google app**, once production has deployed with the variables: in Branding,
   set the home page to the production address, the privacy policy link to
   https://abodeo-kappa.vercel.app/privacy.html and the authorised domain to
   `abodeo-kappa.vercel.app` (Vercel's `vercel.app` is a public suffix, so the full address is
   the domain). Then publish the app in Audience. With only these basic permissions and no logo,
   Google needs no verification.

Vercel previews have no sign-in, and report it as unavailable.

### Inspecting and removing an account

In the Neon SQL Editor for the right database:

```sql
-- Version: v1.41.0
--
-- Every account, with what is kept about it and how many projects it has.
select u.id, u.name, u.email, u.created_at, a.account_id as google_id, p.preferred_name,
    c.calendar_id, (select count(*) from project j where j.user_id = u.id) as projects
from auth_user u
left join auth_account a on a.user_id = u.id
left join user_profile p on p.user_id = u.id
left join calendar_link c on c.user_id = u.id;

-- Version: v1.94.0
--
-- Visits before sign-in, newest first, with the label ('' if none) and whether Robin was emailed.
select visited_at, label, welcome, is_bot, country, city, emailed
from site_visit
order by visited_at desc;

-- Version: v1.51.0
--
-- Each account's sign-ins and visits, newest first, with the usage label ('' if none) and each
-- visit's length.
select u.email, s.label, 'sign-in' as kind, s.signed_in_at as at, null::interval as length
from account_sign_in s
join auth_user u on u.id = s.user_id
union all
select u.email, v.label, 'visit', v.started_at, v.last_active_at - v.started_at
from account_visit v
join auth_user u on u.id = v.user_id
order by email, at desc;

-- Version: v1.48.0
--
-- How much each account uses of its 100 MB of images, and the total, in MB.
select u.email, count(*) as images,
    round(sum(i.original_size + i.thumbnail_size) / 1048576.0, 1) as mb
from project_image i
join auth_user u on u.id = i.user_id
group by u.email
union all
select 'total', count(*), round(coalesce(sum(original_size + thumbnail_size), 0) / 1048576.0, 1)
from project_image;

-- Version: v1.48.0
--
-- Removes an account, with its sessions, Google link, profile, calendar link, history,
-- projects and images.
delete from auth_user where email = 'someone@example.com';
```

To check that nothing extra is stored, `auth_account`'s token and scope columns, `auth_user.image`
and `auth_session`'s `ip_address` and `user_agent` should all be empty.

### Costs

Everything is on free tiers: Google sign-in costs nothing, the Neon free plan allows each
database 1 GB of storage, 100 compute-hours and 5 GB of network transfer a month (it sleeps when
unused), and the Vercel Hobby plan covers the function, with 100 GB of fast data transfer,
1,000,000 invocations a month and a limit of 4.5 MB on a request or response body. Nothing needs a
paid plan or an upgrade. These figures were checked against Neon's and Vercel's documents on
2026-10-22.

Images (AD #48) share the database with sign-in and projects, so they are the main use of it:

- **Storage**: each account may keep 100 MB of images. With fewer than 5 testers (Robin, Andrew and
  perhaps Robin's father) the worst case is half of the 1 GB. Beyond about 8 full accounts there
  is no room for projects, and uploads are refused with a message while existing data is kept.
  There is no limit across accounts, by Robin's decision.
- **Transfer** is the tightest limit. Opening a project with 40 images sends about 1.6 MB of
  thumbnails, and a full-size view up to 5.6 MB (base64). Thumbnails are small, fetched when they
  come into view, and kept in memory, so they are not fetched again in the same page. Check
  Neon's usage page after the first week of testing.
- **If a limit is reached**, Neon suspends the database or refuses writes, which also stops
  sign-in and project saves until the next month, or until space is freed. Use the usage query
  under [Inspecting and removing an account](#inspecting-and-removing-an-account) to watch it.

## Deployment

Abodeo is hosted on [Vercel](https://vercel.com/) at
https://abodeo-kappa.vercel.app/. Anyone with that address can open it without
a Vercel account. The other addresses Vercel generates for each deployment ask
for a Vercel login, because the project uses Vercel's Standard Protection.

### How it is set up

- The Vercel project `abodeo`, on Robin's Hobby plan, is connected to this
  repository. Vercel detects React Router, builds with `npm run build` and
  serves the server rendering as a Vercel Function on Node.js 24.x.
- No Vercel package is installed, so the build warns that Vercel's React Router
  preset was not detected. That is expected.
- The Production environment has the sign-in variables listed under
  [Sign-in](#sign-in). Without them the app still works, with sign-in
  reported as unavailable.
- `main` is the production branch. `vercel.json` also deploys branches whose
  name starts with `Preview-`, as [previews](#previews), and turns off
  deployment for every other branch, so pushing one or opening a pull request
  from it deploys nothing.

### Setting up the Vercel project

This was done once, and is only needed again if the project is recreated.
Importing deploys straight away, so Robin approves the first deployment before
it starts.

1. Make sure `main` contains `vercel.json`, so that only `main` and `Preview-` branches deploy
   from the start.
2. In Vercel, choose Add New, then Project, and import `robinmckenzie/Abodeo`
   from GitHub, giving Vercel's GitHub app access to the repository if asked.
3. Choose Robin's Hobby team and the project name `abodeo`. Keep the detected
   Application Preset, React Router, and leave the build and output overrides
   switched off. Add no environment variables. Selecting Deploy starts the
   first deployment. Vercel added the suffix `-kappa` to the address because
   `abodeo.vercel.app` was taken.
4. In the project's settings, confirm that the production branch is `main`
   (Environments, then Production), the Node.js version is 24.x (Build and
   Deployment) and Vercel Authentication is on with Standard Protection
   (Security, then Deployment Protection).

### How a change reaches production

- Merging or pushing into `main` deploys that commit to production
  automatically. Approving the merge or push therefore approves the deployment,
  as `docs/agents/git-and-prs.md` says.
- Any other deployment, such as using Redeploy in Vercel after a failed build,
  needs Robin's approval first.
- A page opened before a deployment keeps running the old code until it is
  reloaded, so check a new deployment in a fresh window.

### Previews

Pushing a branch whose name starts with `Preview-` (with a capital P) deploys it
to its own address, leaving production as it is. To preview a ticket's branch,
push a copy of it under such a name, for example
`git push origin 170-Living-House:Preview-170-Living-House`.

- The branch must contain the `Preview-*` rule in `vercel.json`, as any branch
  made from a `main` that has it does. A push whose last commit changes only
  `.review/` deploys nothing.
- The branch needs a commit of its own. Pushing one at a commit Vercel has
  already deployed, such as the tip of `main`, created no preview in AD #184.
- To open it, go to the Vercel project's Deployments list and choose the
  deployment. The domain containing `-git-` follows the branch as more is pushed.
  The others are for that one deployment.
- Previews ask for a Vercel login. To show one to somebody without access, use
  Share on the deployment to make a link. The Hobby plan may limit how many.
- Previews have no sign-in and do not use production's database. Projects are
  kept in the browser, separately for each address.
- Delete the branch on GitHub when it is no longer needed.

### Checking a deployment

Robin checks each production deployment. Agents do not run checks against the
deployed site.

1. In the Vercel project's Deployments list, the newest Production deployment
   is Ready and shows branch `main` and the same commit ID and message as the
   latest commit on `main` in GitHub.
2. Open the production address in a private window that is not signed in to
   anything. The welcome screen appears without a sign-in prompt.
3. In the browser's developer tools, the Console shows no errors and the
   Network tab shows the styles and scripts loaded without failures.
4. Open an address that does not exist, such as `/no-such-page`. The 404 page
   appears.

### Trying Vercel's build locally

To check Vercel's build without deploying, create `.vercel/project.json`
containing `{"projectId":"_","orgId":"_","settings":{"framework":"react-router"}}`
and run `npx vercel build`. The output goes to `.vercel/output`, which Git
ignores.
