// The browser's side of removing binned projects for good with their
// appointments (AD #72 Edit And Delete Appointments). Each request names
// the account the page is working for, as the projects requests do.
import {
  readFailure,
  send,
  type AccountFailure,
  type Fetch,
} from "../projects/account-projects";
import {
  binnedProjectsPath,
  type BinnedAppointmentsResponse,
  type BinReturnTarget,
  type ClearExpiredBinResponse,
  type DeleteBinnedProjectRequest,
} from "./binned-projects-api";
import {
  calendarTestAppointmentPath,
  type CalendarStartResponse,
} from "./calendar-api";

export type BinnedAppointmentCount =
  | { ok: true; count: number }
  | { ok: false; reason: AccountFailure | "needs-grant" };

// How many appointments a binned project has, for the confirmation.
export async function readBinnedAppointmentCount(
  accountId: string,
  projectId: string,
  fetchFn: Fetch = fetch,
): Promise<BinnedAppointmentCount> {
  const answer = await send(
    fetchFn,
    accountId,
    `${binnedProjectsPath}?projectId=${encodeURIComponent(projectId)}`,
  );
  if (answer !== "unreachable" && answer.status === 200) {
    const body = answer.body as BinnedAppointmentsResponse | null;
    if (body?.status === "ok" && typeof body.count === "number") {
      return { ok: true, count: body.count };
    }
    if (body?.status === "needs-grant") {
      return { ok: false, reason: "needs-grant" };
    }
    return { ok: false, reason: "unreachable" };
  }
  return { ok: false, reason: readFailure(answer) };
}

export type BinnedProjectDeletion =
  { ok: true } | { ok: false; reason: AccountFailure | "token-expired" };

// Deletes a binned project's appointments from Google Calendar, then the
// project. A project already gone counts as deleted, as when an answer was
// lost and the request is sent again.
export async function deleteBinnedProject(
  accountId: string,
  projectId: string,
  fetchFn: Fetch = fetch,
): Promise<BinnedProjectDeletion> {
  const answer = await send(fetchFn, accountId, binnedProjectsPath, {
    method: "DELETE",
    body: { projectId } satisfies DeleteBinnedProjectRequest,
  });
  if (answer !== "unreachable" && answer.status === 200) return { ok: true };
  if (
    answer !== "unreachable" &&
    answer.status === 401 &&
    (answer.body as { error?: unknown } | null)?.error === "token_expired"
  ) {
    return { ok: false, reason: "token-expired" };
  }
  const reason = readFailure(answer);
  return reason === "not-found" ? { ok: true } : { ok: false, reason };
}

// Clears the account's projects binned for longer than the cooling-off
// period, with their appointments. "unreachable" when Abodeo could not be
// asked.
export async function clearExpiredBin(
  accountId: string,
  fetchFn: Fetch = fetch,
): Promise<ClearExpiredBinResponse | { status: "unreachable" }> {
  const answer = await send(fetchFn, accountId, binnedProjectsPath, {
    method: "POST",
    body: {},
  });
  const body =
    answer !== "unreachable" && answer.status === 200
      ? (answer.body as ClearExpiredBinResponse | null)
      : null;
  if (body?.status === "done" && typeof body.cleared === "number") return body;
  if (body?.status === "needs-grant" || body?.status === "unavailable") {
    return { status: body.status };
  }
  return { status: "unreachable" };
}

// Google's address for a grant that returns the browser to the Bin page, or
// to the dashboard to clear the expired Bin projects, or the reason there is
// none.
export async function startBinGrant(
  accountId: string,
  returnTo: BinReturnTarget,
  fetchFn: Fetch = fetch,
): Promise<{ ok: true; url: string } | { ok: false; reason: AccountFailure }> {
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = undefined;
  }
  const answer = await send(fetchFn, accountId, calendarTestAppointmentPath, {
    method: "POST",
    body: { timeZone, returnTo },
  });
  const url =
    answer !== "unreachable" && answer.status === 200
      ? (answer.body as Partial<CalendarStartResponse> | null)?.url
      : undefined;
  return typeof url === "string"
    ? { ok: true, url }
    : { ok: false, reason: readFailure(answer) };
}
