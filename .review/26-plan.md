# AD #26 Add Playwright Checks - plan

Branch `26-Add-Playwright-For-Browser-Checks`, from `main` at 12cf0d6. No stages: one implementation commit, then fixes found in testing.

Codex plan review: skipped. The change is small tooling with no effect on the app, and the ticket's draft was already reviewed by Codex.

## Files

1. `package.json` and `package-lock.json`: `@playwright/test` as a development dependency, and a `smoke` script, `playwright test`. Installing `@playwright/test` downloads no browser.
2. `playwright.config.ts` at the root:
    - `testDir: "smoke"`, `workers: 1`, `retries: 0`, `fullyParallel: false`.
    - `reporter: "dot"`: one dot per test; on a failure, the error and the screenshot's path.
    - `use`: `channel: "chrome"` (the installed Chrome), one desktop viewport of 1440 by 900, `baseURL` on the suite's port, `screenshot: "only-on-failure"`, `trace: "off"`, `video: "off"`.
    - `outputDir: "test-results"`, emptied by Playwright at the start of each run, and added to `.gitignore`.
    - `webServer`: `npx react-router dev --port 5190 --strictPort`, run from the folder the suite is run in, `url` the dashboard, `reuseExistingServer: false`, quiet output. Playwright stops the server and its child processes afterwards. If port 5190 is taken, Playwright fails before any test with its message that the port is already used. If that message turns out unclear, a short check in `globalSetup` gives one naming port 5190 and the suite.
3. `smoke/projects.spec.ts`: two tests, one per view, sharing one function:
    - Each test is a new browser context, so a new signed-out visitor with empty storage.
    - In place: an init script sets `abodeo-project-presentation` to `in-place` in local storage before the page loads. The floating window is the default and needs nothing.
    - Go to `/dashboard` and wait for "No projects added yet.", which shows only once the browser's projects have loaded after hydration, so that no button is pressed before it works.
    - Add project, type a title, Create. Close the project and check its bar shows.
    - Open it from its bar, change the title, close it, check the bar shows the new title, reopen it and check the title field holds the new title.
    - Delete project, confirm Delete in the dialog, check the bar is gone and the empty message is back.
    - Selectors by role and label (button names, the "Title" label), as a person finds them, so that the refactors' changes to markup do not break them.
4. `vitest.config.ts`: no change. Its `include` is `app/**/*.test.{ts,tsx}`, so `smoke/*.spec.ts` is never collected. Checked by running `npm test`.
5. `tsconfig.json` and `eslint.config.js`: no change expected; both already cover the new files. `test-results/` is added to ESLint's ignores only if it holds anything ESLint reads.
6. `docs/agents/local-checks.md`:
    - Run `npm run smoke` once per stage (or once per ticket without stages) before its commit, from PowerShell in a `C:\` path; not after each edit. Open the screenshot only on a failure.
    - The suite starts its own server on port 5190 and stops it, rather than reusing a running one: an exception to the rule above, so that it never tests another folder's code. Stop a server on that port before running it.
    - A test is added only when a ticket's acceptance criteria name a flow the suite does not cover.
    - One-off checks may use Playwright instead of the DevTools Protocol; its clicks are real mouse events that respect `pointer-events`, so the rule about real clicks still holds.
7. `README.md`: one line under the scripts it lists, if it lists them.

## Risks

- Vite may re-optimise dependencies on the first page load of a fresh server and reload the page. The wait for the empty message has a generous timeout and comes after `goto`, so a reload before it is absorbed. If a run still flakes, the plan is to warm the page once in `globalSetup`, not to add retries.
- Windows: if Playwright leaves the `node` process of the dev server running, the port stays taken and the next run fails clearly. Checked after the first runs with `Get-NetTCPConnection`.

## Validation

- `npm run smoke` passes on this branch (the app is unchanged from `main`) and prints a few lines.
- Break the flow on purpose (for example, a wrong button name in a scratch copy of the test, or a temporary change to the Create button's text) and check the run fails with the error and one screenshot; then undo it.
- Start a server on port 5190 and check the suite fails with a message about the port.
- `npm test` runs no smoke test; `npm run build`, `npm run typecheck`, `npm run lint`, `npm test` pass.
- Afterwards, no `node` process is left on port 5190.

## Changes during implementation

- The dev server's output is ignored, stderr too: each page logs an error for the missing `/favicon.ico`, which is existing behaviour and not this ticket's to change.
- The config removes `NO_COLOR` from its environment, as Node warned in every process Playwright started (agents' shells set `NO_COLOR`, Playwright sets `FORCE_COLOR`).
- `actionTimeout` of 10 seconds, so a broken flow fails quickly rather than at the 30-second test timeout.
- No `globalSetup`: Playwright's message for a taken port names the address and says it is in use. It also suggests `reuseExistingServer: true`, so `local-checks.md` says never to set it.
- No warm-up needed: three runs from a fresh server passed without a reload.
