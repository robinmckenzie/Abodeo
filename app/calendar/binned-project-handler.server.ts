// Removing a binned project for good with its appointments (AD #72 Edit And
// Delete Appointments). Every path that removes a project for good comes
// here, so that none leaves its appointments behind in Google Calendar:
// - GET binnedProjectsPath?projectId= says how many appointments the binned
//   project has, for the confirmation, or that Google's token is needed;
// - DELETE binnedProjectsPath deletes the project's appointments from
//   Google, then the project. If any cannot be deleted, the project stays in
//   the Bin.
// An account with no Abodeo calendar has no appointments, so its project is
// removed without Google. As for the appointments endpoints, the token comes
// from its cookie, or the demo account's stored access, and is never logged.
import {
  accountStoreTimeout,
  respondWithError,
  respondWithJson,
  withTimeout,
} from "../account/account-profile.server";
import { isProjectId } from "../projects/projects-api";
import { readRequestAccount } from "../projects/request-account.server";
import { appointmentProjectProperty } from "./appointments-api";
import {
  binnedProjectsPath,
  type BinnedAppointmentsResponse,
} from "./binned-projects-api";
import type { CalendarRequestDependencies } from "./calendar-handler.server";
import {
  readCalendarAccess,
  type CalendarAccess,
} from "./demo-calendar-access.server";
import { GoogleCalendarError } from "./google-calendar.server";

function reportBinFailure(stage: string, code: string | undefined) {
  console.error(JSON.stringify({ type: "bin_calendar_failed", stage, code }));
}

export function isBinnedProjectsPath(pathname: string) {
  return pathname === binnedProjectsPath;
}

function readFailureCode(error: unknown) {
  if (error instanceof GoogleCalendarError) return error.code;
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[\w-]{1,40}$/.test(code)
    ? code
    : "unknown";
}

// Whether Google refused because the token is no good, so that the person
// should go through Google again.
function isTokenRefused(error: unknown) {
  return (
    error instanceof GoogleCalendarError &&
    (error.code === "google_401" ||
      (error.code === "google_403" && error.isMissingPermission))
  );
}

export async function handleBinnedProjectRequest(
  request: Request,
  dependencies: CalendarRequestDependencies,
): Promise<Response> {
  const {
    readSessionUserId,
    store,
    calendar,
    bin,
    now = Date.now,
    timeout = accountStoreTimeout,
    reportFailure = reportBinFailure,
  } = dependencies;
  const url = new URL(request.url);
  const isDelete = request.method === "DELETE";
  if (request.method !== "GET" && !isDelete) {
    return respondWithError(405, "method_not_allowed");
  }
  if (isDelete) {
    // As for the other endpoints: a form on another site cannot send JSON or
    // the account header.
    const origin = request.headers.get("Origin");
    if (origin !== null && origin !== url.origin) {
      return respondWithJson(403, { error: "forbidden" });
    }
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
      return respondWithError(400, "invalid_request");
    }
  }
  try {
    const account = await readRequestAccount(
      request,
      readSessionUserId,
      timeout,
    );
    if (account.kind === "refused") {
      return respondWithJson(account.status, { error: account.error });
    }
    const { userId } = account;
    let projectId: unknown;
    if (isDelete) {
      try {
        projectId = ((await request.json()) as { projectId?: unknown } | null)
          ?.projectId;
      } catch {
        return respondWithError(400, "invalid_request");
      }
    } else {
      projectId = url.searchParams.get("projectId");
    }
    if (!isProjectId(projectId)) {
      return respondWithError(400, "invalid_request");
    }
    if (!(await withTimeout(bin.isBinned(userId, projectId), timeout))) {
      return respondWithJson(404, { error: "not_found" });
    }
    const access = await readCalendarAccess({
      cookieHeader: request.headers.get("Cookie"),
      userId,
      secret: dependencies.secret,
      isSecure: dependencies.isSecure,
      google: dependencies.google,
      store: dependencies.demoAccess.store,
      now: now(),
      timeout,
      reportFailure,
    });
    const response = await answer(userId, projectId, access);
    // Keeps a token just got from stored access for the requests that follow.
    if (access.cookie) response.headers.append("Set-Cookie", access.cookie);
    return response;
  } catch (error) {
    reportFailure("request", readFailureCode(error));
    return respondWithError(503, "unavailable");
  }

  async function answer(
    userId: string,
    projectId: string,
    { token, hasStoredAccess }: CalendarAccess,
  ) {
    const respond = (body: BinnedAppointmentsResponse) =>
      respondWithJson(200, body);
    const removeProject = async () => {
      const outcome = await withTimeout(
        bin.deletePermanently(userId, projectId),
        timeout,
      );
      return outcome.kind === "done"
        ? respondWithJson(200, {})
        : respondWithJson(404, { error: "not_found" });
    };
    // Stored access never sends the page through Google.
    const needsGrant = () =>
      hasStoredAccess
        ? isDelete
          ? respondWithJson(503, { error: "unavailable" })
          : respond({ status: "unavailable" })
        : isDelete
          ? respondWithJson(401, { error: "token_expired" })
          : respond({ status: "needs-grant" });

    const calendarId = await withTimeout(store.readCalendarId(userId), timeout);
    // No Abodeo calendar: there are no appointments to delete.
    if (calendarId === undefined) {
      return isDelete ? removeProject() : respond({ status: "ok", count: 0 });
    }
    // Before confirming, the token must last long enough to delete.
    if (!token || (!isDelete && token.isNearExpiry)) return needsGrant();
    try {
      const events = await calendar.listEvents(token.accessToken, calendarId, {
        name: appointmentProjectProperty,
        value: projectId,
      });
      if (!isDelete) return respond({ status: "ok", count: events.length });
      // One at a time: a project has few, and Google limits how fast they
      // can be deleted.
      for (const { id } of events) {
        await calendar.deleteEvent(token.accessToken, calendarId, id);
      }
    } catch (error) {
      if (isTokenRefused(error) && !hasStoredAccess) return needsGrant();
      reportFailure(isDelete ? "delete" : "count", readFailureCode(error));
      return isDelete
        ? respondWithJson(503, { error: "unavailable" })
        : respond({ status: "unavailable" });
    }
    return removeProject();
  }
}
