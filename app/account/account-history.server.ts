// The sign-in and visit history (AD #46 Sign-in History), in the
// account_sign_in and account_visit tables of db/account-tables.sql. Only the
// account, the server's own times and the self-declared usage label (AD #51
// Label Account Usage) are kept: nothing from the browser, its clock, its
// address or its details.
import { readErrorCode, type Queryable } from "../server/database.server";
import { respondWithError } from "../server/json-response.server";
import { accountStoreTimeout, withTimeout } from "../server/timeout.server";
import type { ReadSessionUserId } from "./account-auth.server";
import { readLabel } from "./usage-label.server";
import { readVisitorWord } from "./visitor-word.server";

// A visit ends after this long without a click or keypress, so that later
// activity starts a new one. A provisional default.
export const visitGapMinutes = 10;

// How long a sign-in waits for its history entry before carrying on without
// it.
export const signInRecordTimeout = 3000;

export type HistoryStore = {
  // The label is the usage label from the request (AD #51), or "".
  // The word is the visitor's random word (AD #138), or "".
  recordSignIn(userId: string, label: string, word?: string): Promise<void>;
  // Extends the latest visit of the account and label, or starts a new one if
  // it has been idle for visitGapMinutes or more. People using one account
  // under different labels at once each have their own running visit.
  recordActivity(userId: string, label: string, word?: string): Promise<void>;
};

// A Postgres pool: a visit is recorded in a transaction on one connection.
export type HistoryDatabase = Queryable & {
  connect(): Promise<Queryable & { release(): void }>;
};

export function createHistoryStore(database: HistoryDatabase): HistoryStore {
  return {
    async recordSignIn(userId, label, word = "") {
      await database.query(
        "insert into account_sign_in (user_id, label, visitor_word) values ($1, $2, $3)",
        [userId, label, word],
      );
    },
    async recordActivity(userId, label, word = "") {
      const client = await database.connect();
      try {
        await client.query("begin", []);
        // Two reports at once for one account, label and visitor word wait for
        // each other, so that only one starts a visit. Times are taken with
        // clock_timestamp(), after the lock, because now() is the start of the
        // transaction and a report that waited could move a time backwards.
        await client.query(
          "select pg_advisory_xact_lock(hashtext($1 || ':' || $2 || ':' || $3))",
          [userId, label, word],
        );
        const { rows } = await client.query(
          `update account_visit set last_active_at = clock_timestamp()
           where id = (
             select id from account_visit
             where user_id = $1 and label = $2 and visitor_word = $4
             order by last_active_at desc limit 1
           )
           and last_active_at > clock_timestamp() - make_interval(mins => $3)
           returning id`,
          [userId, label, visitGapMinutes, word],
        );
        if (rows.length === 0) {
          await client.query(
            `insert into account_visit
               (user_id, label, visitor_word, started_at, last_active_at)
             values ($1, $2, $3, clock_timestamp(), clock_timestamp())`,
            [userId, label, word],
          );
        }
        await client.query("commit", []);
      } catch (error) {
        await client.query("rollback", []).catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

function reportHistoryFailure(code: string | undefined) {
  console.error(JSON.stringify({ type: "account_history_failed", code }));
}

// Records a sign-in without ever stopping it: a failed or slow write loses
// that entry rather than the sign-in.
export async function recordSignInQuietly(
  history: HistoryStore,
  userId: string,
  label: string,
  word: string,
  {
    timeout = signInRecordTimeout,
    reportFailure = reportHistoryFailure,
  }: {
    timeout?: number;
    reportFailure?: (code: string | undefined) => void;
  } = {},
) {
  try {
    await withTimeout(history.recordSignIn(userId, label, word), timeout);
  } catch (error) {
    reportFailure(readErrorCode(error));
  }
}

export type ActivityRequestDependencies = {
  readSessionUserId: ReadSessionUserId;
  history: HistoryStore;
  timeout?: number;
  reportFailure?: (code: string | undefined) => void;
};

// Handles POST of accountActivityPath. Whose visit is recorded comes only
// from the session cookie, and the body is never read.
export async function handleActivityRequest(
  request: Request,
  {
    readSessionUserId,
    history,
    timeout = accountStoreTimeout,
    reportFailure = reportHistoryFailure,
  }: ActivityRequestDependencies,
): Promise<Response> {
  if (request.method !== "POST") {
    return respondWithError(405, "method_not_allowed");
  }
  // A form on another site cannot send JSON, so it cannot add to the history.
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
    return respondWithError(400, "invalid_request");
  }
  try {
    const userId = await withTimeout(
      readSessionUserId(request.headers),
      timeout,
    );
    if (userId === undefined) return respondWithError(401, "not_signed_in");
    await withTimeout(
      history.recordActivity(
        userId,
        readLabel(request.headers),
        readVisitorWord(request.headers),
      ),
      timeout,
    );
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    reportFailure(readErrorCode(error));
    return respondWithError(503, "unavailable");
  }
}
