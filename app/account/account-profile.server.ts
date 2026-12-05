// The profile endpoint: the signed-in account's preferred name. Whose profile
// is read or changed comes only from the session cookie, never from anything
// else in the request, and only the preferred name is ever read from a body.
import { readErrorCode, type Queryable } from "../server/database.server";
import {
  respondWithError,
  respondWithJson,
} from "../server/json-response.server";
import { accountStoreTimeout, withTimeout } from "../server/timeout.server";

import { normalisePreferredName } from "./account-api";
import type { ReadSessionUserId } from "./account-auth.server";

// Moved to app/server/ and app/account/account-auth.server.ts (AD #192).
// Re-exported only until every importer is pointed at the new modules in
// the ticket's stage 3.
export type { ReadSessionUserId } from "./account-auth.server";
export type { Queryable } from "../server/database.server";
export { readErrorCode } from "../server/database.server";
export {
  accountResponseHeaders,
  respondWithError,
  respondWithJson,
} from "../server/json-response.server";
export { accountStoreTimeout, withTimeout } from "../server/timeout.server";

// Reads and changes preferred names, keyed by account.
export type ProfileStore = {
  read(userId: string): Promise<string | null>;
  // Saves the name, or removes it when null.
  write(userId: string, preferredName: string | null): Promise<void>;
};

// The store over the user_profile table in db/account-tables.sql.
export function createProfileStore(database: Queryable): ProfileStore {
  return {
    async read(userId) {
      const { rows } = await database.query(
        "select preferred_name from user_profile where user_id = $1",
        [userId],
      );
      const name = rows[0]?.preferred_name;
      return typeof name === "string" ? name : null;
    },
    async write(userId, preferredName) {
      if (preferredName === null) {
        await database.query("delete from user_profile where user_id = $1", [
          userId,
        ]);
        return;
      }
      await database.query(
        `insert into user_profile (user_id, preferred_name) values ($1, $2)
         on conflict (user_id) do update
         set preferred_name = excluded.preferred_name, updated_at = now()`,
        [userId, preferredName],
      );
    },
  };
}

function reportProfileFailure(code: string | undefined) {
  console.error(JSON.stringify({ type: "account_profile_failed", code }));
}

// The new preferred name from a PUT body, or undefined if the body is not
// valid. Anything else in the body, such as an account id, is ignored.
async function readProfileUpdate(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return undefined;
  }
  if (typeof body !== "object" || body === null || !("preferredName" in body)) {
    return undefined;
  }
  if (body.preferredName === null) return { preferredName: null };
  const preferredName = normalisePreferredName(body.preferredName);
  return preferredName === undefined ? undefined : { preferredName };
}

export type ProfileRequestDependencies = {
  readSessionUserId: ReadSessionUserId;
  store: ProfileStore;
  timeout?: number;
  reportFailure?: (code: string | undefined) => void;
};

// Handles GET and PUT of accountProfilePath.
export async function handleProfileRequest(
  request: Request,
  {
    readSessionUserId,
    store,
    timeout = accountStoreTimeout,
    reportFailure = reportProfileFailure,
  }: ProfileRequestDependencies,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "PUT") {
    return respondWithError(405, "method_not_allowed");
  }
  // A page on another site cannot send a JSON body without the browser first
  // asking permission, which this endpoint never gives.
  if (
    request.method === "PUT" &&
    !request.headers.get("Content-Type")?.startsWith("application/json")
  ) {
    return respondWithError(400, "invalid_request");
  }
  try {
    const userId = await withTimeout(
      readSessionUserId(request.headers),
      timeout,
    );
    if (userId === undefined) return respondWithError(401, "not_signed_in");
    if (request.method === "GET") {
      const preferredName = await withTimeout(store.read(userId), timeout);
      return respondWithJson(200, { preferredName });
    }
    const update = await readProfileUpdate(request);
    if (!update) return respondWithError(400, "invalid_request");
    await withTimeout(store.write(userId, update.preferredName), timeout);
    return respondWithJson(200, update);
  } catch (error) {
    reportFailure(readErrorCode(error));
    return respondWithError(503, "unavailable");
  }
}
