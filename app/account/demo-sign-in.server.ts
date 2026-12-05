// Signs a visitor in as the demo account without Google (AD #138 Demo Entry
// And Seed). The address /demo takes no input: the account is fixed here, so
// nothing in the request can choose another one.
import { makeSignature } from "better-auth/crypto";

import {
  accountReturnPath,
  accountSeedCalendarPath,
  demoAccountEmail,
  demoArrivalPath,
  siteVisitPath,
} from "./account-api";
import type { AccountAuth, SignInCapture } from "./account-auth.server";
import { readTimeZone } from "./demo-seed-dates";
import { formatLabelCookie, readLabelRequest } from "./usage-label";
import {
  formatVisitorWordCookie,
  makeVisitorWord,
  readVisitorWord,
} from "./visitor-word.server";

// What opening a demo session needs from Better Auth.
export type DemoSessionAuth = Pick<AccountAuth, "$context">;

// The demo account's id, or undefined when it has not signed in with Google
// yet.
export async function findDemoUserId(auth: DemoSessionAuth) {
  const context = await auth.$context;
  const found = await context.internalAdapter.findUserByEmail(demoAccountEmail);
  return found?.user.id;
}

// A session cookie for the demo account, as a Set-Cookie value.
export async function openDemoSessionCookie(
  auth: DemoSessionAuth,
  userId: string,
) {
  const context = await auth.$context;
  const session = await context.internalAdapter.createSession(userId);
  const signature = await makeSignature(session.token, context.secret);
  const { name, attributes } = context.authCookies.sessionToken;
  const parts = [
    `${name}=${encodeURIComponent(`${session.token}.${signature}`)}`,
    `Path=${attributes.path ?? "/"}`,
    `Max-Age=${context.sessionConfig.expiresIn}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (attributes.secure) parts.push("Secure");
  return parts.join("; ");
}

// The label and word of this visit. The word is the browser's, made on its
// first visit. The label is ?label=NAME, or the word when the address has
// none (or PUBLIC), so that every demo visit can be told apart.
export function planDemoVisit(request: Request) {
  const existing = readVisitorWord(request.headers);
  const word = existing || makeVisitorWord();
  const labelRequest = readLabelRequest(new URL(request.url).search);
  const label = labelRequest.kind === "set" ? labelRequest.label : word;
  return { word, label, isNewVisitor: existing === "" };
}

// The address parameter that carries the browser's time zone (AD #198 Demo
// Due Dates In The Visitor's Day), so that the seed's dates are worked out
// from the visitor's today.
const zoneParameter = "zone";

// The time zone /demo was opened with, or undefined when the address has
// none. An empty or unknown zone is UTC.
function readZoneParameter(request: Request) {
  const zone = new URL(request.url).searchParams.get(zoneParameter);
  return zone === null ? undefined : readTimeZone(zone);
}

// A link to /demo cannot carry the browser's time zone, so a new visitor is
// first given this page, which opens the same address again with the zone
// added. It sets no cookies, so the visitor is still new when it does.
// Replacing the address keeps the page out of the history, so that Back does
// not come to it.
function respondWithZoneRequest() {
  const script = `const address = new URL(location.href);
address.searchParams.set(${JSON.stringify(zoneParameter)}, Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");
location.replace(address);`;
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Abodeo</title><script>${script}</script></head><body></body></html>`,
    {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}

// Says that the calendar is still to be put back to the seed, after a new
// visitor's reset, and in which time zone. Sent only to the request that does
// it, which clears it.
const calendarDueCookieName = "abodeo_demo_calendar";
const calendarDueLifetimeSeconds = 10 * 60;

function formatCalendarDueCookie(
  timeZone: string,
  maxAge: number,
  isSecure: boolean,
) {
  return `${calendarDueCookieName}=${encodeURIComponent(timeZone)}; Max-Age=${maxAge}; Path=${accountSeedCalendarPath}; HttpOnly; SameSite=Lax${
    isSecure ? "; Secure" : ""
  }`;
}

export function clearCalendarDueCookie(isSecure: boolean) {
  return formatCalendarDueCookie("", 0, isSecure);
}

// The time zone of the reset whose calendar is still to be put back, or
// undefined when none is due.
export function readCalendarDueZone(headers: Headers) {
  for (const part of (headers.get("Cookie") ?? "").split(";")) {
    const [name, value = ""] = part.trim().split("=");
    if (name !== calendarDueCookieName || value === "") continue;
    try {
      return readTimeZone(decodeURIComponent(value));
    } catch {
      return "UTC";
    }
  }
  return undefined;
}

// Says that the visit the landing page reports next is a demo entry (AD #140
// Demo Visit Tracking), new or returning, so that the site visit records and
// emails it instead of its own email, and /demo itself waits for nothing.
// Sent only to the site visit, which clears it.
const demoEntryCookieName = "abodeo_demo_entry";
const demoEntryLifetimeSeconds = 10 * 60;

export type DemoEntry = "new" | "returning";

function formatDemoEntryCookie(
  value: DemoEntry | "",
  maxAge: number,
  isSecure: boolean,
) {
  return `${demoEntryCookieName}=${value}; Max-Age=${maxAge}; Path=${siteVisitPath}; HttpOnly; SameSite=Lax${
    isSecure ? "; Secure" : ""
  }`;
}

export function clearDemoEntryCookie(isSecure: boolean) {
  return formatDemoEntryCookie("", 0, isSecure);
}

// The entry in the request's cookie, or undefined if there is none.
export function readDemoEntry(headers: Headers): DemoEntry | undefined {
  for (const part of (headers.get("Cookie") ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name !== demoEntryCookieName) continue;
    if (value === "new" || value === "returning") return value;
  }
  return undefined;
}

// Signs in as the demo account. Only the label and the time zone in the
// address are read; the rest of the query is ignored. A new visitor whose
// address has no time zone is first sent back with it. The label and word
// are kept in cookies for later requests and in the capture for the
// sign-in's own record. A new visitor first has the account reset to the
// saved seed in their time zone (resetToSeed says whether there was one) and
// moves on to the welcome screen, which asks for the calendar to be put back,
// so that /demo never waits for Google. A returning visitor finds the account
// as they left it, on the projects page.
export async function respondWithDemoSignIn(
  request: Request,
  auth: DemoSessionAuth,
  capture: SignInCapture = {},
  resetToSeed?: (userId: string, timeZone: string) => Promise<unknown>,
) {
  const visit = planDemoVisit(request);
  const timeZone = readZoneParameter(request);
  if (visit.isNewVisitor && timeZone === undefined) {
    return respondWithZoneRequest();
  }
  capture.demoUsage = { label: visit.label, word: visit.word };
  const userId = await findDemoUserId(auth);
  if (!userId) return new Response(null, { status: 404 });
  const resetZone = timeZone ?? "UTC";
  const wasReset =
    visit.isNewVisitor && (await resetToSeed?.(userId, resetZone)) === true;
  const cookie = await openDemoSessionCookie(auth, userId);
  const isSecure = new URL(request.url).protocol === "https:";
  const headers = new Headers({
    Location: new URL(
      visit.isNewVisitor ? demoArrivalPath : accountReturnPath,
      request.url,
    ).toString(),
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", cookie);
  if (wasReset) {
    headers.append(
      "Set-Cookie",
      formatCalendarDueCookie(resetZone, calendarDueLifetimeSeconds, isSecure),
    );
  }
  headers.append(
    "Set-Cookie",
    formatDemoEntryCookie(
      visit.isNewVisitor ? "new" : "returning",
      demoEntryLifetimeSeconds,
      isSecure,
    ),
  );
  headers.append("Set-Cookie", formatLabelCookie(visit.label, isSecure));
  headers.append("Set-Cookie", formatVisitorWordCookie(visit.word, isSecure));
  return new Response(null, { status: 302, headers });
}
