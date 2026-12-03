# AD #201 No Emails From Local Copies - plan

## Approach

`readAccountDeployment` already tells production, preview and local apart: the development
server, and any server with no `VERCEL_ENV` of `production` or `preview`, is local. Previews have
no sign-in, so no account runtime, so they record no visits and send no emails today; nothing
changes for them.

- `app/account/visit-alert.server.ts`: `readVisitAlertSettings(env, deployment)` returns
  `undefined` on a local deployment unless `VISIT_ALERT_LOCAL` is `true` (case and spaces
  ignored). Production is unchanged. With no settings, visits and demo events are still saved and
  no email is sent, as already happens when the Resend settings are missing. Nothing is logged.
- `app/account/account-handler.server.ts`: pass `config.deployment` when reading the settings.
- `vite.config.ts`: load `VISIT_ALERT_LOCAL` from `.env.local` with the other settings.
- `app/account/visit-alert.server.test.ts`: existing tests read as production; new tests for local
  without the setting, local with `true`, and local with another value.
- `README.md`: the setting in the visit email table, and the sentence about development.

`VISIT_ALERT_IGNORE_LABELS` (`readIgnoredLabels`) is read separately and is unaffected.

## Validation

- Build, typecheck, lint and tests.
- Local dev server in this worktree, whose `.env.local` has the Resend settings, started with a
  scratch `--import` script (outside the repo) that wraps `fetch` and logs only the URL and status
  of calls to `api.resend.com`, never headers or bodies:
    - Without `VISIT_ALERT_LOCAL`: open `/demo` in headless Chrome and step into the tour; the new
      `demo_event` rows appear in the local database and no Resend call is logged.
    - With `VISIT_ALERT_LOCAL=true`: open `/demo` and start the tour; Resend calls are logged with
      status 200, so a few real emails reach Robin.
- Production behaviour is covered by the unit tests; the live site can only be confirmed by Robin
  after deployment.

Plan review skipped: the change is small and low-risk.
