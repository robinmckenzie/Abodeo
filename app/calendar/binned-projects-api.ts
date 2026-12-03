// Removing binned projects for good with their appointments (AD #72 Edit And
// Delete Appointments), between the server and the browser. Both sides
// import it, so it uses neither Node nor browser APIs. The endpoint is under
// the Calendar path because Google's token cookie is sent only there.
import { calendarBasePath } from "./calendar-api";

export const binnedProjectsPath = `${calendarBasePath}/binned-projects`;

// The Bin page, where Google returns the browser after a grant started there.
export const binPagePath = "/bin";

// What the browser sends to start a grant that returns to the Bin.
export const binReturnTarget = "bin";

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
