// Removing binned projects for good with their appointments (AD #72 Edit And
// Delete Appointments), between the server and the browser. Both sides
// import it, so it uses neither Node nor browser APIs. The endpoint is under
// the Calendar path because Google's token cookie is sent only there.
import { calendarBasePath } from "./calendar-api";

export const binnedProjectsPath = `${calendarBasePath}/binned-projects`;

// The Bin page, where Google returns the browser after a grant started there.
export const binPagePath = "/bin";

// What the browser sends to start a grant that returns to the Bin page, or
// to the dashboard to clear the expired Bin projects.
export const binReturnTarget = "bin";
export const expiredBinReturnTarget = "expired-bin";
export type BinReturnTarget =
  typeof binReturnTarget | typeof expiredBinReturnTarget;

export function isBinReturnTarget(value: unknown): value is BinReturnTarget {
  return value === binReturnTarget || value === expiredBinReturnTarget;
}

// The dashboard's address when Google returns the browser there to clear
// the expired Bin projects: ?bin=expired, with the Calendar result.
export const expiredBinReturnParameter = "bin";
export const expiredBinReturnValue = "expired";

// GET binnedProjectsPath?projectId=: how many appointments the binned
// project has. "needs-grant" when Google's token is missing or near expiry,
// so that the person goes through Google before confirming.
export type BinnedAppointmentsResponse =
  | { status: "ok"; count: number }
  | { status: "needs-grant" }
  | { status: "unavailable" };

// DELETE binnedProjectsPath with { projectId }: 200 once the project's
// appointments and the project are gone. 401 token_expired, 404 not_found
// and 503 unavailable leave the project in the Bin.
export type DeleteBinnedProjectRequest = { projectId: string };

// POST binnedProjectsPath: clears the projects binned for longer than the
// cooling-off period, with their appointments, when the dashboard loads.
// "needs-grant" when the account has appointments and no usable token: it
// has connected before, as it has an Abodeo calendar. "unavailable" when
// any could not be cleared; those stay in the Bin.
export type ClearExpiredBinResponse =
  | { status: "done"; cleared: number }
  | { status: "needs-grant" }
  | { status: "unavailable" };
