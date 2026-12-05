// A project's appointments (AD #70 Add Appointments To Projects), which are
// events in the account's Abodeo calendar in Google Calendar, linked to the
// project by a private property. Abodeo keeps no copy. The endpoints make
// every Google call, with the token from its cookie, so the browser never
// sees the token:
// - GET calendarConnectionPath says whether the token is good enough to open
//   the appointment form;
// - GET calendarAppointmentsPath?projectId= lists the project's appointments;
// - POST calendarAppointmentsPath adds one;
// - PUT calendarAppointmentsPath replaces one, and DELETE deletes one (AD #72
//   Edit And Delete Appointments), each naming its project and event.
// Like the projects endpoints, each names the account the page works for.
// Neither the token nor Google's response bodies are logged.
// The demo account's token comes from its stored access when the cookie has
// none (AD #138 Demo Entry And Seed), and that account is never told to go
// through Google: where another would be, it is told appointments are
// unavailable.
import {
  respondWithError,
  respondWithJson,
} from "../server/json-response.server";
import { accountStoreTimeout, withTimeout } from "../server/timeout.server";
import { isProjectId } from "../projects/projects-api";
import { readRequestAccount } from "../projects/request-account.server";
import {
  appointmentProjectProperty,
  calendarAppointmentsPath,
  calendarConnectionPath,
  validateAppointmentFields,
  type Appointment,
  type AppointmentsResponse,
  type ConnectionResponse,
} from "./appointments-api";
import {
  insertAbodeoEvent,
  normaliseTimeZone,
  type CalendarRequestDependencies,
} from "./calendar-handler.server";
import {
  readCalendarAccess,
  type CalendarAccess,
} from "./demo-calendar-access.server";
import {
  GoogleCalendarError,
  type CalendarEvent,
  type CalendarEventRecord,
} from "./google-calendar.server";

function reportAppointmentFailure(stage: string, code: string | undefined) {
  console.error(JSON.stringify({ type: "appointment_failed", stage, code }));
}

export function isAppointmentPath(pathname: string) {
  return (
    pathname === calendarConnectionPath || pathname === calendarAppointmentsPath
  );
}

function readFailureCode(error: unknown) {
  if (error instanceof GoogleCalendarError) return error.code;
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[\w-]{1,40}$/.test(code)
    ? code
    : "unknown";
}

// Whether Google refused because the token is no good (ended, or without the
// Calendar permission), so that the person should go through Google again.
function isTokenRefused(error: unknown) {
  return (
    error instanceof GoogleCalendarError &&
    (error.code === "google_401" ||
      (error.code === "google_403" && error.isMissingPermission))
  );
}

// Google's event IDs are letters, digits and, for a repeating event's
// occurrences, an underscore and a time.
function isEventId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,1024}$/.test(value);
}

// The event for Google from the form's fields in a request body, or
// undefined if they are not valid. The whole event is sent, so that an edit
// overwrites any change made in Google.
function readEvent(
  body: Record<string, unknown>,
  projectId: string,
  timeZone: string | null,
): CalendarEvent | undefined {
  const { title, notes, allDay, start, end } = body;
  if (
    typeof title !== "string" ||
    typeof notes !== "string" ||
    typeof allDay !== "boolean" ||
    typeof start !== "string" ||
    typeof end !== "string"
  ) {
    return undefined;
  }
  const fields = validateAppointmentFields({
    title,
    notes,
    allDay,
    start,
    end,
  });
  // A timed appointment needs the browser's time zone to be placed.
  if (!fields.ok || (!allDay && timeZone === null)) return undefined;
  const value = fields.value;
  const placeTime = (wallTime: string) => ({
    dateTime: `${wallTime}:00`,
    ...(timeZone ? { timeZone } : {}),
  });
  return {
    summary: value.title,
    description: value.notes,
    extendedProperties: {
      private: { [appointmentProjectProperty]: projectId },
    },
    start: value.allDay ? { date: value.start } : placeTime(value.start),
    end: value.allDay ? { date: value.end } : placeTime(value.end),
  };
}

function readTime(time: CalendarEvent["start"]) {
  return "date" in time ? time.date : time.dateTime;
}

function toAppointment(event: CalendarEventRecord): Appointment {
  return {
    id: event.id,
    title: event.summary,
    notes: event.description,
    allDay: "date" in event.start,
    start: readTime(event.start),
    end: readTime(event.end),
  };
}

export async function handleAppointmentRequest(
  request: Request,
  dependencies: CalendarRequestDependencies,
): Promise<Response> {
  const {
    readSessionUserId,
    store,
    calendar,
    secret,
    demoAccess,
    hasProject,
    now = Date.now,
    timeout = accountStoreTimeout,
    reportFailure = reportAppointmentFailure,
  } = dependencies;
  const url = new URL(request.url);
  const isConnection = url.pathname === calendarConnectionPath;
  const isWrite =
    !isConnection && ["POST", "PUT", "DELETE"].includes(request.method);
  if (request.method !== "GET" && !isWrite) {
    return respondWithError(405, "method_not_allowed");
  }
  if (isWrite) {
    // A form on another site cannot send JSON or the account header, so this
    // stops other sites changing appointments, as for the other endpoints.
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
    const access = await readCalendarAccess({
      cookieHeader: request.headers.get("Cookie"),
      userId,
      secret,
      isSecure: dependencies.isSecure,
      google: dependencies.google,
      store: demoAccess.store,
      now: now(),
      timeout,
      reportFailure,
    });
    const response = await answer(userId, access);
    // Keeps a token just got from stored access for the requests that follow.
    if (access.cookie) response.headers.append("Set-Cookie", access.cookie);
    return response;
  } catch (error) {
    reportFailure("request", readFailureCode(error));
    return respondWithError(503, "unavailable");
  }

  async function answer(
    userId: string,
    { token, hasStoredAccess }: CalendarAccess,
  ) {
    if (isConnection) {
      const ready = token !== undefined && !token.isNearExpiry;
      // Not ready sends the page through Google, which stored access never
      // needs.
      if (!ready && hasStoredAccess) {
        return respondWithError(503, "unavailable");
      }
      return respondWithJson(200, { ready } satisfies ConnectionResponse);
    }

    if (!isWrite) {
      const projectId = url.searchParams.get("projectId");
      if (!isProjectId(projectId)) {
        return respondWithError(400, "invalid_request");
      }
      if (!(await withTimeout(hasProject(userId, projectId), timeout))) {
        return respondWithJson(404, { error: "not_found" });
      }
      const calendarId = await withTimeout(
        store.readCalendarId(userId),
        timeout,
      );
      const respond = (body: AppointmentsResponse) =>
        respondWithJson(200, body);
      const needsGrant = () =>
        respond(
          hasStoredAccess
            ? { status: "unavailable" }
            : {
                status: "needs-grant",
                connectedBefore: calendarId !== undefined,
              },
        );
      if (!token) return needsGrant();
      // No Abodeo calendar yet: there genuinely are no appointments.
      if (calendarId === undefined) {
        return respond({ status: "ok", appointments: [] });
      }
      try {
        const events = await calendar.listEvents(
          token.accessToken,
          calendarId,
          { name: appointmentProjectProperty, value: projectId },
        );
        return respond({
          status: "ok",
          appointments: events.map(toAppointment),
        });
      } catch (error) {
        if (isTokenRefused(error) && !hasStoredAccess) return needsGrant();
        // Never an empty list: a 404 can also mean no access to the calendar.
        reportFailure("list", readFailureCode(error));
        return respond({ status: "unavailable" });
      }
    }

    let body: Record<string, unknown>;
    try {
      body = ((await request.json()) as Record<string, unknown> | null) ?? {};
    } catch {
      return respondWithError(400, "invalid_request");
    }
    const { projectId, eventId } = body;
    const isDelete = request.method === "DELETE";
    const isUpdate = request.method === "PUT";
    if (
      !isProjectId(projectId) ||
      ((isDelete || isUpdate) && !isEventId(eventId))
    ) {
      return respondWithJson(400, { error: "invalid" });
    }
    const timeZone = normaliseTimeZone(body.timeZone);
    const event = isDelete ? undefined : readEvent(body, projectId, timeZone);
    if (!isDelete && !event) return respondWithJson(400, { error: "invalid" });
    if (!(await withTimeout(hasProject(userId, projectId), timeout))) {
      return respondWithJson(404, { error: "not_found" });
    }
    if (!token) {
      return hasStoredAccess
        ? respondWithJson(503, { error: "unavailable" })
        : respondWithJson(401, { error: "token_expired" });
    }
    const { accessToken } = token;
    const stage = isDelete ? "delete" : isUpdate ? "update" : "create";
    try {
      if (event && !isUpdate) {
        const created = await insertAbodeoEvent({
          accessToken,
          userId,
          timeZone,
          event,
          store,
          calendar,
          timeout,
          reportFailure,
        });
        return respondWithJson(200, { appointment: toAppointment(created) });
      }
      const calendarId = await withTimeout(
        store.readCalendarId(userId),
        timeout,
      );
      // Only an event that carries this project's property may be changed.
      const isProjectEvent =
        calendarId !== undefined &&
        (
          await calendar.listEvents(accessToken, calendarId, {
            name: appointmentProjectProperty,
            value: projectId,
          })
        ).some(({ id }) => id === eventId);
      if (!isProjectEvent || !isEventId(eventId)) {
        return respondWithJson(404, { error: "not_found" });
      }
      if (!event) {
        await calendar.deleteEvent(accessToken, calendarId, eventId);
        return respondWithJson(200, { deleted: true });
      }
      const updated = await calendar.updateEvent(
        accessToken,
        calendarId,
        eventId,
        event,
      );
      if (updated === "not-found") {
        return respondWithJson(404, { error: "not_found" });
      }
      return respondWithJson(200, { appointment: toAppointment(updated) });
    } catch (error) {
      if (isTokenRefused(error) && !hasStoredAccess) {
        return respondWithJson(401, { error: "token_expired" });
      }
      reportFailure(stage, readFailureCode(error));
      return respondWithJson(503, { error: "unavailable" });
    }
  }
}
