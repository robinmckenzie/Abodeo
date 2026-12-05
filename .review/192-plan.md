# AD #192 Route API Requests From One Table - plan

Branch `192-Route-API-Requests-From-One-Table`, from `main` at 03f6820, in the worktree `C:\dev\Abodeo-199-Refactoring-Improvements`.

Codex plan review: skipped. The change is a behaviour-preserving refactor covered by a large handler test file, and the ticket's draft was already reviewed. The implementation review by Codex stays mandatory.

## Smaller split (decision 4)

The ticket's stage 2 is split in two, so that the 22-file change is mechanical and needs little context:

1. Route table (as the ticket's stage 1).
2. Preparatory: create the shared server modules and move the code into them. `account-profile.server.ts` re-exports the moved names for now, so no other file changes and everything still builds.
3. Finishing: point every importer at the new modules (a scripted rewrite of import lines), remove the re-exports, fold in the two local `Queryable` copies, and remove the `TECH_DEBT.md` entry.

Robin approved this as decision 5 A on 5 December 2026, and the ticket body now lists three stages.

## Stage 1: the route table

### New `app/account/api-routes.server.ts`

```ts
export type ApiRoute = {
  matches(pathname: string): boolean;
  handle(request: Request, runtime: AccountRuntime): Promise<Response>;
  // Where the usual 503 is wrong when sign-in is not configured.
  respondUnconfigured?(request: Request): Response;
};

// The first match wins, so images come before projects.
export const apiRoutes: ApiRoute[] = [ ... ];

export function findApiRoute(pathname: string): ApiRoute | undefined;
```

- `AccountRuntime` stays in `account-handler.server.ts` (the handler tests build it directly) and is imported here with `import type`.
- One entry per endpoint, each adapting the runtime to the feature's existing handler exactly as the branches in `createAccountRequestHandler` do now (decision 1): profile, activity, seed, seed calendar, site visit, demo event, demo activity, demo activity access, Calendar, appointments, binned projects, images, people, projects. Features keep exporting only a matcher and a handler; the exact-path matchers use the path constants from `account-api.ts`.
- Only the Calendar entry has `respondUnconfigured`, set to `respondCalendarUnavailable`. Appointments and binned projects keep the usual 503.
- The demo-event entry returns `respondWithError(503, "unavailable")` itself when there is no demo-event store, as `fail()` does for that path now.
- Images come before projects, with a comment. `isProjectsPath` no longer needs `!isImages` in front of it.

### `app/account/account-handler.server.ts`

`createAccountRequestHandler` becomes:

1. `/api/account/status`, as now, before anything else.
2. `const route = findApiRoute(pathname)`. With no route and `!isEnabledAuthPath(pathname)`, the same 404 as now.
3. The sign-in start content-type check, as now, before the runtime opens.
4. Open the runtime. If none: `route?.respondUnconfigured?.(request) ?? respondUnavailable(request)`.
5. `route ? route.handle(request, runtime) : handleAuthRequest(...)`, inside the same try, catch and `finally` close as now.

- `fail()` becomes a named function `respondUnavailable(request)`: the dashboard redirect for Google's callback, otherwise 503, unchanged.
- Better Auth stays in the handler, as the fallback after the table, not as a table entry: it is the only endpoint that needs the handler's `reportFailure`, the sign-in check before the runtime opens, the doubled timeout, and the callback and sign-out changes. The file comment and a comment at the end of the table say so, so the table plus that one line is the whole picture.
- The file's opening comment is updated to point at the table.

### Tests

- `account-handler.server.test.ts`: unchanged. It already covers unknown paths, including unused Better Auth endpoints, returning 404 before the runtime opens (line 286) and an unknown Calendar path (line 382).
- New `api-routes.server.test.ts`: `findApiRoute` gives the images entry for an image path under `/api/projects/...`, the projects entry for a project path, and nothing for an unknown path or a Better Auth path.
- One handler test that an image request for the signed-in account is answered by the images handler (200 with the image), not projects.

## Stage 2: shared server modules (preparatory)

New folder `app/server/` for code the whole server shares (module names were left to planning):

- `app/server/json-response.server.ts`: `accountResponseHeaders`, `respondWithJson`, `respondWithError`. The body type of `respondWithJson` becomes `object`, as the existing union already reduces to it, so the module does not name a profile type.
- `app/server/timeout.server.ts`: `accountStoreTimeout`, `withTimeout`.
- `app/server/database.server.ts`: `Queryable` (gaining the optional `rowCount?: number | null` that `calendar-store.server.ts` needs, which a Neon pool and the test fakes already satisfy) and `readErrorCode`.
- `ReadSessionUserId` moves to `app/account/account-auth.server.ts`, beside the Better Auth setup it reads.

`account-profile.server.ts` keeps `ProfileStore`, `createProfileStore`, `ProfileRequestDependencies` and `handleProfileRequest`, and for this stage only re-exports the moved names, marked as temporary. Names are kept as they are, so the move is mechanical.

## Stage 3: switch the importers (finishing)

- Rewrite the import lines in the 20 non-test and 2 test files that import `account-profile.server.ts`, so each imports from where the name now lives. Done with a short script, then checked by `npm run typecheck`.
- Remove the re-exports from `account-profile.server.ts`.
- `calendar-store.server.ts` and `demo-calendar-access.server.ts` drop their local `Queryable` and import the shared one (decision 3).
- Remove "Shared server infrastructure lives in the profile module" from `TECH_DEBT.md`.
- `git grep` that only profile code imports from `account-profile.server` and no local `type Queryable` remains.

## Out of scope

- `createDemoRequestHandler` repeating the open, close and timeout pattern for `/demo` (noted in the technical review).
- Renaming `accountStoreTimeout` or `accountResponseHeaders`, which are no longer account-specific; it would only add churn.

## Validation, each stage

- `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run smoke` once before each stage's commit.
- Stage 1 changes what answers every API request, so it is also checked in the running app: sign-in (Google, as far as can be driven locally, otherwise the demo sign-in at `/demo`) and a project save while signed in, plus curl for the 404 on an unknown path and `/api/account/status`. Stages 2 and 3 move code only; build, tests and smoke suffice, with the same running-app check repeated once after stage 3.
