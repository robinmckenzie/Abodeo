// Talks to the account endpoints. Every request gives up after
// requestTimeout, so a server or database that does not answer leaves
// sign-in reported as unavailable instead of waiting for ever.
import {
  accountActivityPath,
  siteVisitPath,
  accountProfilePath,
  accountSeedCalendarPath,
  accountSeedPath,
  accountStatusPath,
  authBasePath,
  demoActivityAccessPath,
  demoActivityPath,
  demoEventPath,
  type AccountProfileResponse,
  type DemoActivityAccessResponse,
  type DemoEventReport,
  type AccountStatusResponse,
  type SeedSaveRequest,
  type SeedSaveResponse,
  type SeedStatusResponse,
} from "./account-api";
import type { DemoActivityResponse } from "./demo-activity";

export const requestTimeout = 8000;

type Fetch = typeof fetch;

// Who is signed in, as far as this page knows. expiresAt is when the
// session ends, in milliseconds, unless it is renewed before then.
export type AccountSession =
  // Sign-in is not set up here, as on previews.
  | { kind: "not-configured" }
  | { kind: "unavailable" }
  | { kind: "signed-out" }
  | {
      kind: "signed-in";
      id: string;
      name: string;
      email: string;
      expiresAt: number | null;
    };

export type ProfileFailure = "signed-out" | "invalid" | "unavailable";

export class ProfileError extends Error {
  readonly failure: ProfileFailure;

  constructor(failure: ProfileFailure) {
    super(failure);
    this.failure = failure;
  }
}

function sendRequest(fetchFn: Fetch, path: string, init: RequestInit = {}) {
  return fetchFn(path, {
    credentials: "same-origin",
    signal: AbortSignal.timeout(requestTimeout),
    ...init,
  });
}

function sendJson(
  fetchFn: Fetch,
  path: string,
  body: unknown,
  method = "POST",
) {
  return sendRequest(fetchFn, path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Whether sign-in works here and, if so, who is signed in.
export async function loadAccountSession(
  fetchFn: Fetch = fetch,
): Promise<AccountSession> {
  try {
    const status = await sendRequest(fetchFn, accountStatusPath);
    const statusBody: unknown = status.ok ? await status.json() : undefined;
    const configured = (statusBody as Partial<AccountStatusResponse>)
      ?.configured;
    if (configured === false) return { kind: "not-configured" };
    if (configured !== true) return { kind: "unavailable" };
    const response = await sendRequest(fetchFn, `${authBasePath}/get-session`);
    if (!response.ok) return { kind: "unavailable" };
    const body: unknown = await response.json();
    if (body === null) return { kind: "signed-out" };
    const user = isRecord(body) ? body.user : undefined;
    const session = isRecord(body) ? body.session : undefined;
    if (
      !isRecord(user) ||
      typeof user.id !== "string" ||
      typeof user.name !== "string" ||
      typeof user.email !== "string"
    ) {
      return { kind: "unavailable" };
    }
    const expiresAt = isRecord(session)
      ? Date.parse(String(session.expiresAt))
      : NaN;
    return {
      kind: "signed-in",
      id: user.id,
      name: user.name,
      email: user.email,
      expiresAt: Number.isNaN(expiresAt) ? null : expiresAt,
    };
  } catch {
    return { kind: "unavailable" };
  }
}

async function readProfileResponse(response: Response) {
  if (response.status === 401) throw new ProfileError("signed-out");
  if (response.status === 400) throw new ProfileError("invalid");
  const body: unknown = response.ok ? await response.json() : undefined;
  const name = isRecord(body)
    ? (body as Partial<AccountProfileResponse>).preferredName
    : undefined;
  if (name === null || typeof name === "string") return name;
  throw new ProfileError("unavailable");
}

async function withProfileErrors(work: () => Promise<string | null>) {
  try {
    return await work();
  } catch (error) {
    throw error instanceof ProfileError
      ? error
      : new ProfileError("unavailable");
  }
}

export function loadPreferredName(fetchFn: Fetch = fetch) {
  return withProfileErrors(async () =>
    readProfileResponse(await sendRequest(fetchFn, accountProfilePath)),
  );
}

// Saves the preferred name, or clears it with null, and gives what was saved.
export function savePreferredName(
  preferredName: string | null,
  fetchFn: Fetch = fetch,
) {
  return withProfileErrors(async () =>
    readProfileResponse(
      await sendJson(fetchFn, accountProfilePath, { preferredName }, "PUT"),
    ),
  );
}

// Google's sign-in address. The server decides what Google is asked for and
// where the person returns to.
export async function requestSignInAddress(fetchFn: Fetch = fetch) {
  const response = await sendJson(fetchFn, `${authBasePath}/sign-in/social`, {
    provider: "google",
  });
  const body: unknown = response.ok ? await response.json() : undefined;
  const url = isRecord(body) ? body.url : undefined;
  if (typeof url !== "string") throw new Error("Sign-in could not start.");
  return url;
}

// Ends this browser's session.
export async function signOut(fetchFn: Fetch = fetch) {
  const response = await sendJson(fetchFn, `${authBasePath}/sign-out`, {});
  if (!response.ok) throw new Error("Sign-out did not complete.");
}

// Tells the server that the signed-in person clicked or typed, for the visit
// history. The server takes the time and the account from its own clock and
// the session.
export async function reportActivity(fetchFn: Fetch = fetch) {
  const response = await sendJson(fetchFn, accountActivityPath, {});
  if (!response.ok) throw new Error("Activity was not recorded.");
}

// Tells the server that the page was opened, whether or not anyone is signed
// in (AD #94). The label travels in its cookie. welcome says that the address
// asked for the welcome screen.
export async function reportVisit(welcome: boolean, fetchFn: Fetch = fetch) {
  // keepalive lets the report finish if the visitor leaves the page at once.
  const response = await sendRequest(fetchFn, siteVisitPath, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ welcome }),
    keepalive: true,
  });
  if (!response.ok) throw new Error("The visit was not recorded.");
}

// The last demo report sent or waiting to be sent. Each report waits for it.
let lastDemoReport: Promise<unknown> = Promise.resolve();

// Tells the server what the demo's visitor did (AD #140 Demo Visit
// Tracking), with the page it happened on. The label and word travel in
// their cookies. The server saves each report at the time it arrives, so
// reports are sent one at a time, each after the one before it is answered,
// to keep the record and the emails in the order things happened. keepalive
// lets a report already sent finish if the visitor leaves the page; a
// failure is dropped. Gives a promise that settles once this report is done.
export function reportDemoEvent(
  event: DemoEventReport,
  fetchFn: Fetch = fetch,
  page = window.location.pathname + window.location.search,
) {
  const body = JSON.stringify({ ...event, page });
  lastDemoReport = lastDemoReport.then(() =>
    sendRequest(fetchFn, demoEventPath, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined),
  );
  return lastDemoReport;
}

// The saved seed in a response, or undefined if it is not one.
function readSavedSeed(value: unknown): SeedSaveResponse | undefined {
  const saved = isRecord(value) ? (value as Partial<SeedSaveResponse>) : {};
  return typeof saved.savedAt === "string" &&
    typeof saved.projectCount === "number" &&
    typeof saved.peopleCount === "number" &&
    typeof saved.imageCount === "number" &&
    typeof saved.appointmentCount === "number"
    ? (saved as SeedSaveResponse)
    : undefined;
}

// Whether the demo seed control shows, and what the saved seed holds
// (AD #138). Anything that goes wrong hides the control.
export async function loadSeedStatus(
  fetchFn: Fetch = fetch,
): Promise<SeedStatusResponse> {
  try {
    const response = await sendRequest(fetchFn, accountSeedPath);
    const body: unknown = response.ok ? await response.json() : undefined;
    const status = isRecord(body) ? (body as Partial<SeedStatusResponse>) : {};
    return {
      canSave: status.canSave === true,
      seed: readSavedSeed(status.seed) ?? null,
    };
  } catch {
    return { canSave: false, seed: null };
  }
}

// Asks the server to put the demo's calendar back to the seed, after a new
// visitor's /demo. It waits for Google, which can take ten seconds, so it has
// no time limit, and keepalive lets it finish if the visitor leaves the page.
export async function requestSeedCalendar(fetchFn: Fetch = fetch) {
  await fetchFn(accountSeedCalendarPath, {
    method: "POST",
    credentials: "same-origin",
    keepalive: true,
  });
}

// Saves the demo account's projects, people and images as the seed. Gives
// "too-large" if its images are over the limits, "past-date" if a due date or
// an appointment start has passed (a day ends at midnight in the browser's
// time zone), or undefined if it could not be saved.
export async function saveSeed(
  fetchFn: Fetch = fetch,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): Promise<SeedSaveResponse | "too-large" | "past-date" | undefined> {
  try {
    const response = await sendJson(
      fetchFn,
      accountSeedPath,
      { timeZone } satisfies SeedSaveRequest,
      "PUT",
    );
    if (response.status === 413) return "too-large";
    if (response.status === 422) return "past-date";
    return readSavedSeed(response.ok ? await response.json() : undefined);
  } catch {
    return undefined;
  }
}

// Whether the signed-in account may see the demo activity (AD #141), which
// only Robin's may. False when it cannot be told.
export async function loadDemoActivityAccess(fetchFn: Fetch = fetch) {
  try {
    const response = await sendRequest(fetchFn, demoActivityAccessPath);
    const body: unknown = response.ok ? await response.json() : undefined;
    return (
      isRecord(body) &&
      (body as Partial<DemoActivityAccessResponse>).canView === true
    );
  } catch {
    return false;
  }
}

export type DemoActivityResult =
  | { kind: "ready"; events: DemoActivityResponse["events"] }
  | { kind: "not-allowed" }
  | { kind: "unavailable" };

// Every demo event, for Robin's account. Anyone else, signed in or not, is
// not allowed.
export async function loadDemoActivity(
  fetchFn: Fetch = fetch,
): Promise<DemoActivityResult> {
  try {
    const response = await sendRequest(fetchFn, demoActivityPath);
    if (response.status === 401 || response.status === 403) {
      return { kind: "not-allowed" };
    }
    const body: unknown = response.ok ? await response.json() : undefined;
    const events = isRecord(body)
      ? (body as Partial<DemoActivityResponse>).events
      : undefined;
    return Array.isArray(events)
      ? { kind: "ready", events }
      : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
