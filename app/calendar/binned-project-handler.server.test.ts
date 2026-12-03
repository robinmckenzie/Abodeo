// @vitest-environment node
import { describe, expect, it } from "vitest";

import { handleBinnedProjectRequest } from "./binned-project-handler.server";
import type { CalendarRequestDependencies } from "./calendar-handler.server";
import { createCalendarTokenCookie } from "./calendar-token.server";
import { saveDemoCalendarAccess } from "./demo-calendar-access.server";
import type { CalendarEvent } from "./google-calendar.server";
import {
  createFakeCalendarDependencies,
  testAccessToken,
  testRefreshedToken,
  testRefreshToken,
  testSecret,
} from "./test-calendar.server";

const origin = "http://localhost:5173";
const startTime = Date.parse("2026-12-03T09:20:00Z");
const minute = 60_000;

function setUp() {
  const fakes = createFakeCalendarDependencies();
  fakes.binned.add("user-1/p-1");
  fakes.binned.add("user-1/p-2");
  const failures: [string, string | undefined][] = [];
  const dependencies: CalendarRequestDependencies = {
    ...fakes.dependencies,
    readSessionUserId: async () => "user-1",
    now: () => startTime,
    reportFailure: (stage, code) => failures.push([stage, code]),
  };
  return { ...fakes, dependencies, failures };
}

type TestSetUp = ReturnType<typeof setUp>;

async function tokenCookie(expiresIn = 59 * minute) {
  const setCookie = await createCalendarTokenCookie({
    secret: testSecret,
    isSecure: false,
    accessToken: testAccessToken,
    userId: "user-1",
    expiresAt: startTime + expiresIn,
    now: startTime,
  });
  return setCookie.split(";")[0];
}

const event = (projectId: string, summary: string): CalendarEvent => ({
  summary,
  description: "",
  start: { date: "2026-12-10" },
  end: { date: "2026-12-11" },
  extendedProperties: { private: { abodeoProject: projectId } },
});

// An Abodeo calendar with two appointments for p-1 and one for p-2.
function addCalendar(test: TestSetUp) {
  test.store.links.set("user-1", "calendar-1");
  test.calendar.calendars.set("calendar-1", {
    summary: "Abodeo",
    events: [
      { ...event("p-1", "Survey"), id: "e1" },
      { ...event("p-2", "Delivery"), id: "e2" },
      { ...event("p-1", "Fitting"), id: "e3" },
    ],
  });
}

const eventIds = (test: TestSetUp) =>
  test.calendar.calendars.get("calendar-1")?.events.map(({ id }) => id);

async function count(test: TestSetUp, projectId: string, cookie?: string) {
  const response = await handleBinnedProjectRequest(
    new Request(
      `${origin}/api/calendar/binned-projects?projectId=${projectId}`,
      {
        headers: {
          "X-Abodeo-Account": "user-1",
          ...(cookie ? { Cookie: cookie } : {}),
        },
      },
    ),
    test.dependencies,
  );
  return { status: response.status, body: await response.json() };
}

async function remove(
  test: TestSetUp,
  projectId: string,
  cookie?: string,
  extraHeaders: Record<string, string> = {},
) {
  const response = await handleBinnedProjectRequest(
    new Request(`${origin}/api/calendar/binned-projects`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "X-Abodeo-Account": "user-1",
        ...(cookie ? { Cookie: cookie } : {}),
        ...extraHeaders,
      },
      body: JSON.stringify({ projectId }),
    }),
    test.dependencies,
  );
  return { status: response.status, body: await response.json() };
}

describe("counting a binned project's appointments", () => {
  it("counts only that project's appointments", async () => {
    const test = setUp();
    addCalendar(test);

    expect(await count(test, "p-1", await tokenCookie())).toEqual({
      status: 200,
      body: { status: "ok", count: 2 },
    });
  });

  it("counts none without Google for an account with no Abodeo calendar", async () => {
    const test = setUp();

    expect((await count(test, "p-1")).body).toEqual({ status: "ok", count: 0 });
    expect(test.calendar.tokensUsed).toEqual([]);
  });

  it("asks for a grant when the token is missing, near expiry or refused", async () => {
    const test = setUp();
    addCalendar(test);

    expect((await count(test, "p-1")).body).toEqual({ status: "needs-grant" });
    expect(
      (await count(test, "p-1", await tokenCookie(4 * minute))).body,
    ).toEqual({ status: "needs-grant" });
    test.calendar.failures.listEvents = "google_401";
    expect((await count(test, "p-1", await tokenCookie())).body).toEqual({
      status: "needs-grant",
    });
    test.calendar.failures.listEvents = "google_500";
    expect((await count(test, "p-1", await tokenCookie())).body).toEqual({
      status: "unavailable",
    });
  });

  it("refuses a project that is not in the Bin, and another account", async () => {
    const test = setUp();
    test.projects.add("user-1/p-3");

    expect((await count(test, "p-3")).status).toBe(404);
    const other = await handleBinnedProjectRequest(
      new Request(`${origin}/api/calendar/binned-projects?projectId=p-1`, {
        headers: { "X-Abodeo-Account": "user-2" },
      }),
      test.dependencies,
    );
    expect(other.status).toBe(409);
  });
});

describe("deleting a binned project for good", () => {
  it("deletes its appointments from Google, then the project, leaving the others", async () => {
    const test = setUp();
    addCalendar(test);

    const response = await remove(test, "p-1", await tokenCookie());

    expect(response.status).toBe(200);
    expect(eventIds(test)).toEqual(["e2"]);
    expect(test.binned.has("user-1/p-1")).toBe(false);
    expect(test.binned.has("user-1/p-2")).toBe(true);
  });

  it("deletes the project without Google for an account with no Abodeo calendar", async () => {
    const test = setUp();

    expect((await remove(test, "p-1")).status).toBe(200);
    expect(test.binned.has("user-1/p-1")).toBe(false);
    expect(test.calendar.tokensUsed).toEqual([]);
  });

  it("keeps the project in the Bin when the token has ended", async () => {
    const test = setUp();
    addCalendar(test);

    expect(await remove(test, "p-1")).toEqual({
      status: 401,
      body: { error: "token_expired" },
    });
    expect(eventIds(test)).toEqual(["e1", "e2", "e3"]);
    expect(test.binned.has("user-1/p-1")).toBe(true);
  });

  it("keeps the project in the Bin, and says so, when Google will not delete an appointment", async () => {
    const test = setUp();
    addCalendar(test);
    test.calendar.failures.deleteEvent = "google_500";

    expect((await remove(test, "p-1", await tokenCookie())).status).toBe(503);
    expect(test.binned.has("user-1/p-1")).toBe(true);
    expect(test.failures).toContainEqual(["delete", "google_500"]);
  });

  it("refuses another site and a project not in the Bin", async () => {
    const test = setUp();
    addCalendar(test);

    expect(
      (
        await remove(test, "p-1", await tokenCookie(), {
          Origin: "https://evil.example",
        })
      ).status,
    ).toBe(403);
    expect((await remove(test, "p-9", await tokenCookie())).status).toBe(404);
    expect(eventIds(test)).toEqual(["e1", "e2", "e3"]);
  });

  it("uses the demo account's stored access, never asking for a grant", async () => {
    const test = setUp();
    addCalendar(test);
    await saveDemoCalendarAccess(
      test.demoAccess.store,
      testSecret,
      "user-1",
      testRefreshToken,
    );

    expect((await count(test, "p-1")).body).toEqual({ status: "ok", count: 2 });
    expect((await remove(test, "p-1")).status).toBe(200);
    expect(eventIds(test)).toEqual(["e2"]);
    expect(new Set(test.calendar.tokensUsed)).toEqual(
      new Set([testRefreshedToken]),
    );

    test.google.refresh.fail = true;
    expect((await count(test, "p-2")).body).toEqual({ status: "unavailable" });
    expect((await remove(test, "p-2")).status).toBe(503);
  });
});

describe("clearing the expired Bin projects", () => {
  async function clear(test: TestSetUp, cookie?: string) {
    const response = await handleBinnedProjectRequest(
      new Request(`${origin}/api/calendar/binned-projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Abodeo-Account": "user-1",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: "{}",
      }),
      test.dependencies,
    );
    return { status: response.status, body: await response.json() };
  }

  it("clears each expired project with its appointments, leaving the rest", async () => {
    const test = setUp();
    addCalendar(test);
    test.expired.add("user-1/p-1");

    expect((await clear(test, await tokenCookie())).body).toEqual({
      status: "done",
      cleared: 1,
    });
    expect(eventIds(test)).toEqual(["e2"]);
    expect(test.binned.has("user-1/p-1")).toBe(false);
    expect(test.binned.has("user-1/p-2")).toBe(true);
  });

  it("asks Google nothing when nothing has expired", async () => {
    const test = setUp();
    addCalendar(test);

    expect((await clear(test)).body).toEqual({ status: "done", cleared: 0 });
    expect(test.calendar.tokensUsed).toEqual([]);
  });

  it("clears without Google for an account with no Abodeo calendar", async () => {
    const test = setUp();
    test.expired.add("user-1/p-1");

    expect((await clear(test)).body).toEqual({ status: "done", cleared: 1 });
    expect(test.binned.has("user-1/p-1")).toBe(false);
    expect(test.calendar.tokensUsed).toEqual([]);
  });

  it("asks for a grant, clearing nothing, when the token has ended or is refused", async () => {
    const test = setUp();
    addCalendar(test);
    test.expired.add("user-1/p-1");

    expect((await clear(test)).body).toEqual({ status: "needs-grant" });
    test.calendar.failures.listEvents = "google_401";
    expect((await clear(test, await tokenCookie())).body).toEqual({
      status: "needs-grant",
    });
    expect(test.binned.has("user-1/p-1")).toBe(true);
    expect(eventIds(test)).toEqual(["e1", "e2", "e3"]);
  });

  it("keeps a project in the Bin, and says so, when Google will not delete its appointments", async () => {
    const test = setUp();
    addCalendar(test);
    test.expired.add("user-1/p-1");
    test.calendar.failures.deleteEvent = "google_500";

    expect((await clear(test, await tokenCookie())).body).toEqual({
      status: "unavailable",
    });
    expect(test.binned.has("user-1/p-1")).toBe(true);
    expect(test.failures).toContainEqual(["clear", "google_500"]);
  });

  it("clears with the demo account's stored access, never asking for a grant", async () => {
    const test = setUp();
    addCalendar(test);
    test.expired.add("user-1/p-1");
    await saveDemoCalendarAccess(
      test.demoAccess.store,
      testSecret,
      "user-1",
      testRefreshToken,
    );
    test.google.refresh.fail = true;

    expect((await clear(test)).body).toEqual({ status: "unavailable" });
    test.google.refresh.fail = false;
    expect((await clear(test)).body).toEqual({ status: "done", cleared: 1 });
    expect(eventIds(test)).toEqual(["e2"]);
  });
});
