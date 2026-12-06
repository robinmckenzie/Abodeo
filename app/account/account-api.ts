// The account API between the server and the browser. Both sides import it,
// so it uses neither Node nor browser APIs.

// Where Better Auth's own endpoints are served.
export const authBasePath = "/api/auth";
export const accountStatusPath = "/api/account/status";
export const accountProfilePath = "/api/account/profile";
// Where the page reports a click or keypress, for the visit history.
export const accountActivityPath = "/api/account/activity";

// The demo seed (AD #138): whether the control shows, and saving the seed.
export const accountSeedPath = "/api/account/seed";
// Where the welcome screen asks for the seed's appointments to be put back
// in the calendar, after a new visitor's /demo.
export const accountSeedCalendarPath = "/api/account/seed/calendar";

// Where /demo sends a new visitor: the welcome screen, marked as a demo
// arrival so that it shows whatever the browser holds and asks for the
// calendar to be put back.
export const demoArrivalParameter = "demo";
export const demoArrivalPath = `/?${demoArrivalParameter}`;

export function isDemoArrival(search: string) {
  return new URLSearchParams(search).has(demoArrivalParameter);
}

// The demo account (AD #138). Fixed here, so that nothing in a request can
// choose another one.
export const demoAccountEmail = "abodeodemo@gmail.com";

// Where the page reports a visit, signed in or not (AD #94).
export const siteVisitPath = "/api/visit";

// Where the demo reports what its visitor did (AD #140 Demo Visit Tracking).
export const demoEventPath = "/api/demo/event";

// The demo activity page (AD #141): every demo event, and whether the
// signed-in account may see them, which only Robin's own account may.
export const demoActivityPath = "/api/demo/activity";
export const demoActivityAccessPath = "/api/demo/activity/access";

export type DemoActivityAccessResponse = { canView: boolean };

// What the demo reports. The entry kinds come from the site visit, not the
// browser.
export const demoEventKinds = [
  "entry_new",
  "entry_returning",
  "tour_start",
  "tour_restart",
  "step",
  "tour_finished",
  "tour_skipped",
  "click",
] as const;

export type DemoEventKind = (typeof demoEventKinds)[number];

// One report from the browser. The label and the visitor's word travel in
// their cookies. A step and a skip carry the step, numbered from 1, the
// tour's length and the step's name; a click carries what was clicked.
export type DemoEventReport = {
  kind: Exclude<DemoEventKind, "entry_new" | "entry_returning">;
  stepNumber?: number;
  stepCount?: number;
  stepName?: string;
  page?: string;
  target?: string;
};

// Where sign-in and sign-out return to, so that neither the welcome screen
// nor the returning-visitor logo sequence plays first.
export const accountReturnPath = "/dashboard";

export const preferredNameMaxLength = 50;

export type AccountStatusResponse = { configured: boolean };

// The signed-in account's preferred name, or null when none is set.
export type AccountProfileResponse = { preferredName: string | null };

export type AccountErrorCode =
  | "not_signed_in"
  | "not_allowed"
  | "invalid_request"
  | "seed_too_large"
  | "seed_past_date"
  | "method_not_allowed"
  | "unavailable";

// What the saved seed holds, and when it was saved (an ISO time).
// A save of the demo seed: the browser's time zone, in which a date that has
// gone cannot be saved (AD #198 Demo Due Dates In The Visitor's Day).
export type SeedSaveRequest = { timeZone: string };

export type SeedSaveResponse = {
  savedAt: string;
  projectCount: number;
  peopleCount: number;
  imageCount: number;
  appointmentCount: number;
};

// canSave: this is the demo account under one of Robin's own labels. seed is
// null if no seed is saved, and for everyone else.
export type SeedStatusResponse = {
  canSave: boolean;
  seed: SeedSaveResponse | null;
};

// restored: the calendar was put back by this request.
export type SeedCalendarResponse = { restored: boolean };

// The most the seed's images may hold, to spare the database quota
// (provisional): each original, and all files together.
export const maxSeedImageBytes = 1024 * 1024;
export const maxSeedTotalBytes = 4 * 1024 * 1024;

export type AccountErrorResponse = { error: AccountErrorCode };

// A preferred name as it is stored: without surrounding spaces, and 1 to
// preferredNameMaxLength characters long. Undefined for anything else,
// including a name that is only spaces.
export function normalisePreferredName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim();
  return name.length > 0 && [...name].length <= preferredNameMaxLength
    ? name
    : undefined;
}
