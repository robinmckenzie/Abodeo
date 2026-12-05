// Removing a binned project for good with its appointments (AD #72 Edit And
// Delete Appointments). Every path that removes a project for good comes
// here, so that none leaves its appointments behind in Google Calendar:
// - GET binnedProjectsPath?projectId= says how many appointments the binned
//   project has, for the confirmation, or that Google's token is needed;
// - DELETE binnedProjectsPath deletes the project's appointments from
//   Google, then the project. If any cannot be deleted, the project stays in
//   the Bin;
// - POST binnedProjectsPath clears the projects binned for longer than the
//   cooling-off period in the same way, when the dashboard loads. Any that
//   cannot be cleared stay in the Bin.
// An account with no Abodeo calendar has no appointments, so its project is
// removed without Google. As for the appointments endpoints, the token comes
// from its cookie, or the demo account's stored access, and is never logged.
import {
  respondWithError,
  respondWithJson,
} from "../server/json-response.server";
import { accountStoreTimeout, withTimeout } from "../server/timeout.server";
import { isProjectId } from "../projects/projects-api";
import { readRequestAccount } from "../projects/request-account.server";
import { appointmentProjectProperty } from "./appointments-api";
import {
  binnedProjectsPath,
  type BinnedAppointmentsResponse,
  type ClearExpiredBinResponse,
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
  const isClear = request.method === "POST";
  if (request.method !== "GET" && !isDelete && !isClear) {
    return respondWithError(405, "method_not_allowed");
  }
  if (isDelete || isClear) {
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
    const readAccess = () =>
      readCalendarAccess({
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
    if (isClear) return await clearExpired(userId);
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
    const access = await readAccess();
    const response = await answer(userId, projectId, access);
    // Keeps a token just got from stored access for the requests that follow.
    if (access.cookie) response.headers.append("Set-Cookie", access.cookie);
    return response;

    // Clears each expired project with its appointments. Google is reached
    // only when there are some and the account has an Abodeo calendar.
    async function clearExpired(userId: string) {
      const respond = (body: ClearExpiredBinResponse) =>
        respondWithJson(200, body);
      const expired = await withTimeout(bin.listExpiredBin(userId), timeout);
      if (expired.length === 0) return respond({ status: "done", cleared: 0 });
      const calendarId = await withTimeout(
        store.readCalendarId(userId),
        timeout,
      );
      const access = calendarId === undefined ? undefined : await readAccess();
      const withCookie = (response: Response) => {
        if (access?.cookie) {
          response.headers.append("Set-Cookie", access.cookie);
        }
        return response;
      };
      if (access && !access.token) {
        return withCookie(
          respond({
            status: access.hasStoredAccess ? "unavailable" : "needs-grant",
          }),
        );
      }
      let cleared = 0;
      for (const projectId of expired) {
        try {
          if (calendarId !== undefined && access?.token) {
            await deleteAppointments(
              access.token.accessToken,
              calendarId,
              projectId,
            );
          }
          const outcome = await withTimeout(
            bin.deletePermanently(userId, projectId),
            timeout,
          );
          if (outcome.kind === "done") cleared += 1;
        } catch (error) {
          if (isTokenRefused(error) && !access?.hasStoredAccess) {
            return withCookie(respond({ status: "needs-grant" }));
          }
          reportFailure("clear", readFailureCode(error));
          return withCookie(respond({ status: "unavailable" }));
        }
      }
      return withCookie(respond({ status: "done", cleared }));
    }
  } catch (error) {
    reportFailure("request", readFailureCode(error));
    return respondWithError(503, "unavailable");
  }

  // Deletes each of the project's appointments, one at a time: a project
  // has few, and Google limits how fast they can be deleted.
  async function deleteAppointments(
    accessToken: string,
    calendarId: string,
    projectId: string,
  ) {
    const events = await calendar.listEvents(accessToken, calendarId, {
      name: appointmentProjectProperty,
      value: projectId,
    });
    for (const { id } of events) {
      await calendar.deleteEvent(accessToken, calendarId, id);
    }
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
      if (!isDelete) {
        const events = await calendar.listEvents(
          token.accessToken,
          calendarId,
          { name: appointmentProjectProperty, value: projectId },
        );
        return respond({ status: "ok", count: events.length });
      }
      await deleteAppointments(token.accessToken, calendarId, projectId);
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
