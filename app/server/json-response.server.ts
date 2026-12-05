// The JSON answers every API endpoint gives, never cached.
import type {
  AccountErrorCode,
  AccountErrorResponse,
} from "../account/account-api";

export const accountResponseHeaders = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
} as const;

export function respondWithJson(status: number, body: object) {
  return new Response(JSON.stringify(body), {
    status,
    headers: accountResponseHeaders,
  });
}

export function respondWithError(status: number, error: AccountErrorCode) {
  return respondWithJson(status, { error } satisfies AccountErrorResponse);
}
