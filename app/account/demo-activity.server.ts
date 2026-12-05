// The demo activity endpoints (AD #141 Demo Activity Page), for Robin's own
// account only:
// - demoActivityPath: GET gives every demo event, oldest first.
// - demoActivityAccessPath: GET says whether the signed-in account may see
//   them, so that the menu can show its link without loading them.
// Robin's account is the one whose email is DEMO_ACTIVITY_EMAIL. Google has
// verified the email, and the demo account's visitors cannot change it. With
// no setting, nobody may see the events.
import type {
  DemoActivityAccessResponse,
  DemoEventKind,
} from "./account-api";
import type {
  DemoActivityEvent,
  DemoActivityResponse,
} from "./demo-activity";
import { readErrorCode, type Queryable } from "../server/database.server";
import {
  respondWithError,
  respondWithJson,
} from "../server/json-response.server";
import { accountStoreTimeout, withTimeout } from "../server/timeout.server";

// The signed-in account's email, from a request's headers, or undefined when
// there is none.
export type ReadSessionEmail = (headers: Headers) => Promise<string | undefined>;

// The email of the account that may see the demo activity, lower case, or
// undefined when it is not set.
export function readDemoActivityEmail(
  env: Record<string, string | undefined>,
) {
  return env.DEMO_ACTIVITY_EMAIL?.trim().toLowerCase() || undefined;
}

export function canViewDemoActivity(
  email: string | undefined,
  allowedEmail: string | undefined,
) {
  return (
    email !== undefined &&
    allowedEmail !== undefined &&
    email.trim().toLowerCase() === allowedEmail
  );
}

export type DemoActivityStore = {
  // Every demo event, oldest first.
  readAll(): Promise<DemoActivityEvent[]>;
};

export function createDemoActivityStore(
  database: Queryable,
): DemoActivityStore {
  return {
    async readAll() {
      const { rows } = await database.query(
        `select id, occurred_at, label, visitor_word, kind, step_number,
           step_count, step_name, page, target
         from demo_event
         order by occurred_at, id`,
        [],
      );
      return rows.map((row) => ({
        id: Number(row.id),
        occurredAt: new Date(row.occurred_at as string | Date).toISOString(),
        label: String(row.label),
        word: String(row.visitor_word),
        kind: row.kind as DemoEventKind,
        stepNumber: row.step_number === null ? null : Number(row.step_number),
        stepCount: row.step_count === null ? null : Number(row.step_count),
        stepName: String(row.step_name),
        page: String(row.page),
        target: String(row.target),
      }));
    },
  };
}

export type DemoActivityDependencies = {
  readSessionEmail: ReadSessionEmail;
  allowedEmail: string | undefined;
  store: DemoActivityStore;
  timeout?: number;
  reportFailure?: (code: string | undefined) => void;
};

function reportDemoActivityFailure(code: string | undefined) {
  console.error(JSON.stringify({ type: "demo_activity_failed", code }));
}

// Handles GET of demoActivityPath.
export async function handleDemoActivityRequest(
  request: Request,
  {
    readSessionEmail,
    allowedEmail,
    store,
    timeout = accountStoreTimeout,
    reportFailure = reportDemoActivityFailure,
  }: DemoActivityDependencies,
): Promise<Response> {
  if (request.method !== "GET") {
    return respondWithError(405, "method_not_allowed");
  }
  try {
    const email = await withTimeout(readSessionEmail(request.headers), timeout);
    if (email === undefined) return respondWithError(401, "not_signed_in");
    if (!canViewDemoActivity(email, allowedEmail)) {
      return respondWithError(403, "not_allowed");
    }
    const events = await withTimeout(store.readAll(), timeout);
    return respondWithJson(200, {
      events,
    } satisfies DemoActivityResponse);
  } catch (error) {
    reportFailure(readErrorCode(error));
    return respondWithError(503, "unavailable");
  }
}

// Handles GET of demoActivityAccessPath. Signed out is simply false.
export async function handleDemoActivityAccessRequest(
  request: Request,
  {
    readSessionEmail,
    allowedEmail,
    timeout = accountStoreTimeout,
    reportFailure = reportDemoActivityFailure,
  }: Omit<DemoActivityDependencies, "store">,
): Promise<Response> {
  if (request.method !== "GET") {
    return respondWithError(405, "method_not_allowed");
  }
  try {
    const email = await withTimeout(readSessionEmail(request.headers), timeout);
    return respondWithJson(200, {
      canView: canViewDemoActivity(email, allowedEmail),
    } satisfies DemoActivityAccessResponse);
  } catch (error) {
    reportFailure(readErrorCode(error));
    return respondWithError(503, "unavailable");
  }
}
