# AD #72 Edit And Delete Appointments - plan

Agent: Claude Code. Plan only, 2026-11-09. Nothing implemented. Written against the ticket body of 2026-11-09 and the code on `main` (b81e1ca). `.review/72-pr1-plan.md` and `.review/72-review-notes.md` are superseded. The discarded return-and-resume refactor is saved in `.review/72-discarded-refactor.patch`.

One pull request, built in six stages of commits. The branch is brought up to date after PRs #121, #126 and #125 merge.

## Token since AD #115 Open Projects Without Calendar Connection Interruptions

Still the encrypted `abodeo_calendar_token` cookie, `HttpOnly`, `Path=/api/calendar`, about an hour (`calendar-token.server.ts`). What changed: sign-in now sets it too (`addSignInCalendarToken` in `account-handler.server.ts`), besides the Google callback. "Near expiry" is under 5 minutes.

Consequence: `/api/projects` never receives the token. Anything that deletes Google events must run on a `/api/calendar/...` endpoint, not inside the project store.

## Stages

**1. Edit and delete one appointment on the server.** Behaviour: `PATCH` and `DELETE` on `/api/calendar/appointments` change Google and give 401 `token_expired` when the token is refused. Already built in commits `909052c` (`patchEvent`, `deleteEvent`) and `c561b85` (endpoints). Still needed: re-run their tests after the merge of main; confirm `DELETE` takes the same project and token checks. Files: `google-calendar.server.ts`, `appointment-handler.server.ts`, `test-calendar.server.ts`.

**2. Edit form and Delete on each appointment.** Behaviour: each row has Edit and Delete. Edit opens the form filled in, Save changes it, and the list refreshes only after success. Delete asks first (Cancel focused) and removes the row only after Google confirms. Before either, the page asks the connection endpoint; if the token is missing or near expiry it goes through Google and returns to the project, and the person clicks again (reuse `connect(false)`; no form or dialog is reopened, nothing stored). Save with an expired token shows the existing "connection ended" error and changes nothing. Already built: `formatLocalWallTime` (`3366152`) and `readAppointmentFields` (`12c2f6e`), which fill the form. Still needed: `AppointmentForm` takes an initial appointment; the hook gains `edit` and `remove`; Delete dialog in the style of `delete-project-dialog.tsx`. Files: `project-appointments.tsx`, `use-project-appointments.ts`, `appointments-api.ts`.

**3. Deleting a project keeps its appointments.** Behaviour: Delete's confirmation says appointments are kept for the 2-day grace period; restoring returns them. The Bin and restore already behave this way. Files: `delete-project-dialog.tsx` wording and test.

**4. Delete Permanently removes appointments.** Behaviour: the Bin's dialog names how many appointments will be deleted, then deleting removes them from Google, then the project and its data. If the token is not ready, the Bin goes through Google and returns to the Bin, and the person clicks again. If Google refuses any event, the project stays in the Bin and the person sees an error. A person with no Calendar connection has no appointments: the count is 0 and no Google call is made. Files:
- `calendar-grant.server.ts`, `calendar-handler.server.ts`, `appointments-api.ts`: the return target gains a place (dashboard or Bin), because Google now returns only to the dashboard;
- a count endpoint and a remove endpoint under `/api/calendar/` (new file beside `appointment-handler.server.ts`, routed in `account-handler.server.ts`);
- `hasProject` must also find a binned project (it uses `projects.read`, which skips binned ones);
- `project-store.server.ts` gives the calendar side a way to list expired projects and delete one;
- `bin.tsx`, `delete-project-dialog.tsx`.

**5. Automatic clearing on a dashboard visit.** Behaviour: after the dashboard loads, it asks the calendar side to clear expired Bin projects. For each: no Calendar connection, so remove it without Google; token good, so delete its events then the project; token ended and the person has connected before, so go through Google by itself (the existing one automatic reconnect per load); if that is blocked or fails, the project stays in the Bin and the dashboard shows Connect Google Calendar. The Bin page never clears. Files: `project-store.server.ts` (`purgeExpired` stops deleting rows itself, so no project vanishes without its events), the endpoint from stage 4, `dashboard.tsx`, `use-projects.ts` or the hook.

**6. README and handover.** Update README for the new behaviour. Tests go beside each stage. Verify stages 2, 4 and 5 in the running app at one desktop size. Mandatory independent review after the commits.

## Files likely to be renamed or reworked by open PRs (re-check after they merge)

- #125 Rename Dashboard to Projects: `routes/dashboard.tsx` (becomes `projects.tsx`), `routes/bin.tsx`, `bin.test.tsx`, `appointments-api.ts`, `calendar-api.ts`, `calendar-grant.server.ts`, `calendar-handler.server.ts` (+test), `use-project-appointments.ts`, `project-appointments.test.tsx`, `delete-project-dialog.tsx`, `project-store.server.ts`, `account-handler.server.ts` (+test), `README.md`. The return path `/dashboard` and `accountReturnPath` may change.
- #126 Extract Project Editing Lifecycle: `routes/dashboard.tsx`.
- #121 Move Browser Projects Into The Account: `routes/dashboard.tsx`, `dashboard-account.test.tsx`, `README.md`.

## Open decisions

1. **Where automatic clearing runs.** The token cookie is not sent to `/api/projects`.
   - A: a calendar endpoint that the dashboard calls after loading; the project store stops purging by itself. Keeps the token cookie narrow. More moving parts.
   - B: widen the cookie to `Path=/` so the project store can see it. Smaller change, but the token travels with every request.
   - Recommendation: A.
2. **What triggers clearing.** The ticket keeps the "dashboard-save trigger", but the store purges on list, create and save.
   - A: once per dashboard load (the ticket's "next dashboard visit").
   - B: also after saves.
   - Recommendation: A, since every save follows a visit.
3. **One pull request or two.** This is the largest ticket so far, but the stages are small.
   - A: one PR, as asked.
   - B: split after stage 3 (edit/delete appointments, then the Bin lifecycle).
   - Recommendation: A.

## Decisions made (Robin, 2026-11-09)

1. A: automatic clearing runs on a calendar endpoint the dashboard calls after loading. The token cookie stays at `Path=/api/calendar`.
2. A: clearing runs once per dashboard load only. Saves no longer clear. The ticket body was edited to match (signed comment on #72).
3. A: one pull request.
