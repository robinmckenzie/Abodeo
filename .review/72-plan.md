# AD #72 Edit And Delete Appointments - plan

Agent: Claude Code. Plan only, 3 December 2026. Nothing implemented. Written against the ticket body as it stands and `main` at 427b82f, on the branch `72-Edit-and-delete-appointments-v2`. Replaces the plan of 2026-11-09, which was written for the scrapped branch `72-Edit-and-delete-appointments`. None of that branch's code is reused; `.review/72-discarded-refactor.patch` is background only.

The ticket has no Stages section, so this is one pull request, built in the steps below, each its own commit with its tests.

## What `main` has now

- Google's token is still the encrypted `abodeo_calendar_token` cookie, `HttpOnly`, `Path=/api/calendar`, at most 55 minutes, "near expiry" under 5 minutes (`calendar-token.server.ts`). Sign-in sets it as well as the Google callback. So `/api/projects` never sees the token, and anything that deletes Google events must be a `/api/calendar/...` endpoint.
- The demo account (AD #138 Demo Entry And Seed) gets its token from stored access (`demo-calendar-access.server.ts`) and is never sent to Google: where another account would be, it is told appointments are unavailable. The new endpoints follow the same rule through `readCalendarAccess`.
- `google-calendar.server.ts` has `insertEvent`, `listEvents`, `deleteEvent` and `deleteCalendar`, but no update.
- `appointment-handler.server.ts` answers `GET /api/calendar/connection`, `GET` and `POST /api/calendar/appointments`. `hasProject` uses `projects.read`, which skips binned projects.
- The project store clears expired Bin projects (`purgeExpired`) on `list`, `create` and `saveChanges`, without Google. Delete Permanently goes through `DELETE /api/projects/...` (`project-handler.server.ts`), also without Google. Images and their bytes are rows that cascade from the project row, so deleting the row removes all project data.
- The delete dialog (`delete-project-dialog.tsx`) already takes an appointment count and says appointments stay in Google Calendar. In Bin mode it also says "You will lose:" its tasks and images, which is no longer true (they are kept). The Bin passes `appointmentCount={null}`.
- Google returns the browser only to `/dashboard` (`returnToDashboard` in `calendar-handler.server.ts`), optionally at a project.

## Earlier decisions on this ticket that still hold

From Robin on 2026-11-09 (old plan) and the ticket comments: clearing runs on a Calendar endpoint the dashboard calls once after loading, and the token cookie stays at `Path=/api/calendar`; saves and the Bin page never clear; one pull request; after going through Google the person returns and clicks again, with no resumed form or dialog.

## Steps

**1. Edit and delete one appointment on the server.**
- `google-calendar.server.ts`: `updateEvent` (Google's `PUT`, the whole event, including the project property). A full replace, not `PATCH`, so that switching between timed and all-day needs no clearing of the old time field, and a save overwrites any change made in Google, as the ticket says. `deleteEvent` treats Google's 404 and 410 as already deleted.
- `appointment-handler.server.ts`: `PUT` and `DELETE` on `/api/calendar/appointments`, with `projectId` and `eventId` in the body. Same checks as `POST` (origin, JSON, account, project exists, token). A missing token or a refused one gives 401 `token_expired`, and nothing changes. The event is checked to carry this project's property before it is changed (one `listEvents` by property, which the edit's re-list needs anyway).
- `test-calendar.server.ts`: the memory calendar gains `updateEvent`. Tests in `appointment-handler.server.test.ts` and `google-calendar.server.test.ts`.

**2. Edit and Delete on each appointment.**
- `project-appointments.tsx`: each row gets an Edit and a Delete icon button at its right (decision 5). Edit opens the existing `AppointmentForm` filled in from the appointment (a timed start and end as local wall times; all-day as its date); Save calls `edit`, and the list shows the change only after Google confirms. Delete opens the existing `ConfirmDialog` (`app/ui/confirm-dialog.tsx`), Cancel focused, naming the appointment; confirming removes the row only after Google confirms.
- Before either, the page asks `GET /api/calendar/connection`, as Add does. If not ready, it goes through Google (`connect(false)`) and comes back to the project; the person clicks again. Save with an ended token shows the existing "connection ended" message and changes nothing.
- `use-project-appointments.ts`: `edit(eventId, fields)` and `remove(eventId)`, sharing `add`'s error handling.
- `appointments-api.ts`: a helper that turns an `Appointment` into form fields, with its test.

**3. Deleting a project says its data is kept.**
- `delete-project-dialog.tsx` and `delete-project.ts`: in Bin mode, the dialog stops saying "You will lose" and says what is kept and for how long (wording in decision 4). Permanent mode lists tasks, images and appointments as lost, with "deleted from Google Calendar" for appointments. Restore needs no change: the project row and its images were never removed, and the events were never touched.

**4. Delete Permanently removes appointments.**
- A new endpoint file beside `appointment-handler.server.ts`, routed in `account-handler.server.ts` (path `/api/calendar/binned-projects`):
  - `GET ?projectId=`: how many appointments the binned project has, or `needs-grant`. An account with no Abodeo calendar has none, so 0 without Google.
  - `DELETE` with `projectId`: deletes each of the project's events, then the project row. If any event cannot be deleted, the project stays in the Bin and the answer is an error.
- The calendar dependencies gain a small Bin interface from the project store: whether a project is binned, the expired binned projects, and permanent deletion of a binned project. `deletePermanently` moves here; the `/api/projects` permanent-delete route and `deleteAccountProjectPermanently` are removed, so no path removes a project without its events.
- Return to the Bin: the grant start accepts a return place (the Bin) besides a project, the grant cookie keeps it, and `returnToDashboard` becomes a return to that place, with `?calendar=<result>`. `bin.tsx` reads and removes the result.
- `bin.tsx`: Delete Permanently first asks for the count. Ready: the dialog names it. `needs-grant`: it goes through Google and back to the Bin, and the person clicks again. Failure: the dialog shows "Not deleted: ..." and the project stays.

**5. Automatic clearing on a dashboard visit.**
- `project-store.server.ts`: `purgeExpired` is removed from `list`, `create` and `saveChanges`.
- The step 4 endpoint gains `POST` (clear expired): for each expired binned project, if the account has no Abodeo calendar, delete the row; with a good token, delete its events, then the row; with no token, answer `needs-grant` with `connectedBefore`. The demo account uses its stored access.
- `dashboard.tsx` (through a small hook, `use-clear-expired-bin.ts`, to keep the 1,673-line route from growing): after the projects load, call it once per page load. On `needs-grant` from someone who connected before, go through Google by itself, using the same one-per-load counter as opening a project (`automaticReconnects`), and not after `denied`, `wrong-account` or `failed`. If that is not possible, the dashboard shows a notice with a Connect Google Calendar button. On a Google failure, a notice says the project stays in the Bin. Afterwards the Bin count refreshes.

**6. README, tests, checks.**
- README: the appointment endpoints, the new Bin endpoint, and the changed clearing.
- Validate as `reviews-and-validation.md` says: build, typecheck, lint, tests. Browser check at desktop size of what can be reached without Google: the Edit and Delete buttons, the filled-in form, the confirmation, the Bin dialog wording. Where the local database has the demo account's stored access, try edit, delete and Delete Permanently against the demo account's real calendar (the seed reset puts it back); otherwise Robin checks these on the Vercel preview with the acceptance criteria.
- Mandatory implementation review after the last commit.

## Rare cases left out (prototype scope)

Noted in the PR, not built: a multi-day all-day event made in Google (the form edits it as one day); an event deleted in Google while the edit form is open (Save shows the failure message); a tab left open across the 2-day mark; partial deletion when Google fails part-way (the project stays in the Bin with the rest).

## Decisions made (Robin, 3 December 2026)

Numbered on from the 2026-11-09 decisions (1 to 3), which still hold.

4. A: in Bin mode the delete dialog says "Its 3 tasks, 2 images and 1 appointment are kept. You can restore it with them from the Bin for 2 days; after that they are deleted for good, including the appointments in Google Calendar." Nothing about data if it has none.
5. A: Edit and Delete are two small icon buttons (pencil and bin) at the right of each appointment row.
