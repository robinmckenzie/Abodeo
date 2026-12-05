// @vitest-environment node
import { createMemoryDemoSeedStore } from "./test-demo-seed.server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EventEmitter } from "node:events";

import type { SignInCapture } from "./account-auth.server";
import {
  createAccountRequestHandler,
  createDemoRequestHandler,
  listenForPoolErrors,
  type AccountRuntime,
} from "./account-handler.server";
import type { HistoryStore } from "./account-history.server";
import {
  handleProfileRequest,
  type ProfileStore,
} from "./account-profile.server";
import type { Visit, VisitDependencies } from "./site-visit.server";
import {
  createTestAuth,
  signInTestAccount,
  testBaseUrl,
} from "./test-account.server";
import { calendarScope } from "../calendar/calendar-grant.server";
import { readCalendarToken } from "../calendar/calendar-token.server";
import {
  createFakeCalendarDependencies,
  testSecret,
} from "../calendar/test-calendar.server";
import { createMemoryImageStore } from "../projects/test-image-store.server";
import { createPeopleStore } from "../projects/people-store.server";
import { createFakeDatabase } from "../projects/test-database.server";
import { createMemoryProjectStore } from "../projects/test-projects.server";
import type { DemoActivityEvent } from "./demo-activity";

// The one demo event the test runtime holds (AD #141).
const demoActivityEvent: DemoActivityEvent = {
  id: 1,
  occurredAt: "2026-11-28T10:00:00.000Z",
  label: "Acme",
  word: "qwertyui",
  kind: "entry_new",
  stepNumber: null,
  stepCount: null,
  stepName: "",
  page: "/?demo",
  target: "",
};

function createMemoryPeopleStore() {
  return createPeopleStore(createFakeDatabase().database);
}

afterEach(() => {
  vi.restoreAllMocks();
});

function createMemoryProfileStore() {
  const names = new Map<string, string>();
  const store: ProfileStore = {
    read: async (userId) => names.get(userId) ?? null,
    write: async (userId, name) => {
      if (name === null) names.delete(userId);
      else names.set(userId, name);
    },
  };
  return { names, store };
}

// The account ids of each recorded sign-in and activity, in order.
function createMemoryHistory() {
  const signIns: string[] = [];
  const activity: string[] = [];
  const history: HistoryStore = {
    recordSignIn: async (userId) => void signIns.push(userId),
    recordActivity: async (userId) => void activity.push(userId),
  };
  return { signIns, activity, history };
}

// The visits recorded before sign-in, in order.
function createMemoryVisits() {
  const recorded: Visit[] = [];
  const dependencies: VisitDependencies = {
    store: {
      recordVisit: async (visit) => {
        recorded.push(visit);
        return false;
      },
    },
    alerts: undefined,
  };
  return { recorded, dependencies };
}

function createTestHandler() {
  const { signIns, activity, history } = createMemoryHistory();
  const visits = createMemoryVisits();
  const { auth, rows } = createTestAuth(history);
  const { names, store } = createMemoryProfileStore();
  const close = vi.fn(async () => {});
  const calendar = createFakeCalendarDependencies();
  const projectStore = createMemoryProjectStore();
  const runtime: AccountRuntime = {
    handleDemoRequest: async () => new Response(null),
    seed: createMemoryDemoSeedStore(),
    ignoredLabels: [],
    handleAuthRequest: (request) => auth.handler(request),
    readSessionEmail: async (headers) =>
      (await auth.api.getSession({ headers }))?.user.email,
    demoActivity: { readAll: async () => [demoActivityEvent] },
    demoActivityEmail: "robin@example.com",
    readSessionUserId: async (headers) =>
      (await auth.api.getSession({ headers }))?.user.id,
    profiles: store,
    history,
    visits: visits.dependencies,
    projects: projectStore.store,
    people: createMemoryPeopleStore(),
    images: createMemoryImageStore().store,
    calendar: calendar.dependencies,
    seedAppointments: calendar.dependencies,
    signIn: {},
    close,
  };
  const handle = createAccountRequestHandler(
    () => runtime,
    () => true,
    () => {},
  );
  return {
    auth,
    rows,
    names,
    handle,
    close,
    calendar,
    signIns,
    activity,
    visits: visits.recorded,
    projectStore,
  };
}

function request(path: string, init: RequestInit = {}) {
  return new Request(`${testBaseUrl}${path}`, {
    ...init,
    headers: { Origin: testBaseUrl, ...init.headers },
  });
}

function putProfile(cookie: string, body: unknown, query = "") {
  return request(`/api/account/profile${query}`, {
    method: "PUT",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("createAccountRequestHandler", () => {
  it("reports whether sign-in is configured", async () => {
    const configured = createAccountRequestHandler(
      () => undefined,
      () => true,
    );
    const notConfigured = createAccountRequestHandler(
      () => undefined,
      () => false,
    );

    const yes = await configured(request("/api/account/status"));
    const no = await notConfigured(request("/api/account/status"));

    expect(await yes.json()).toEqual({ configured: true });
    expect(await no.json()).toEqual({ configured: false });
  });

  it("reports sign-in and the profile as unavailable when not configured", async () => {
    const handle = createAccountRequestHandler(
      () => undefined,
      () => false,
    );

    for (const path of ["/api/auth/get-session", "/api/account/profile"]) {
      const response = await handle(request(path));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "unavailable" });
    }
  });

  it("returns the browser to the dashboard when Google's return cannot be completed", async () => {
    vi.useFakeTimers();
    try {
      const handle = createAccountRequestHandler(
        () => ({
          handleDemoRequest: async () => new Response(null),
          seed: createMemoryDemoSeedStore(),
          ignoredLabels: [],
          handleAuthRequest: () => new Promise(() => {}),
          readSessionUserId: async () => undefined,
          readSessionEmail: async () => undefined,
          demoActivity: { readAll: async () => [] },
          demoActivityEmail: undefined,
          profiles: createMemoryProfileStore().store,
          history: createMemoryHistory().history,
          visits: createMemoryVisits().dependencies,
          projects: createMemoryProjectStore().store,
          people: createMemoryPeopleStore(),
          images: createMemoryImageStore().store,
          calendar: createFakeCalendarDependencies().dependencies,
          seedAppointments: createFakeCalendarDependencies().dependencies,
          signIn: {},
          close: async () => {},
        }),
        () => true,
        () => {},
      );

      const response = handle(
        request("/api/auth/callback/google?code=c&state=s"),
      );
      await vi.advanceTimersByTimeAsync(10_000);

      expect((await response).status).toBe(302);
      expect((await response).headers.get("Location")).toBe(
        `${testBaseUrl}/dashboard?error=unavailable`,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns the browser to the dashboard when Better Auth answers Google's return with an error", async () => {
    const handle = createAccountRequestHandler(
      () => ({
        handleDemoRequest: async () => new Response(null),
        seed: createMemoryDemoSeedStore(),
        ignoredLabels: [],
        handleAuthRequest: async () => new Response(null, { status: 500 }),
        readSessionUserId: async () => undefined,
        readSessionEmail: async () => undefined,
        demoActivity: { readAll: async () => [] },
        demoActivityEmail: undefined,
        profiles: createMemoryProfileStore().store,
        history: createMemoryHistory().history,
        visits: createMemoryVisits().dependencies,
        projects: createMemoryProjectStore().store,
        people: createMemoryPeopleStore(),
        images: createMemoryImageStore().store,
        calendar: createFakeCalendarDependencies().dependencies,
        seedAppointments: createFakeCalendarDependencies().dependencies,
        signIn: {},
        close: async () => {},
      }),
      () => true,
      () => {},
    );

    const response = await handle(request("/api/auth/callback/google"));

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      `${testBaseUrl}/dashboard?error=unavailable`,
    );
  });

  it("refuses to start sign-in from a request that is not JSON, as a form on another site sends", async () => {
    const { handle, rows } = createTestHandler();

    const response = await handle(
      request("/api/auth/sign-in/social", {
        method: "POST",
        headers: {
          Origin: "https://elsewhere.example",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "provider=google",
      }),
    );

    expect(response.status).toBe(400);
    expect(rows.auth_verification).toEqual([]);
  });

  it("refuses addresses the app does not use, before opening the database", async () => {
    const openRuntime = vi.fn(() => undefined);
    const handle = createAccountRequestHandler(openRuntime, () => true);

    for (const path of [
      "/api/auth/update-user",
      "/api/auth/list-accounts",
      "/api/auth/sign-in/email",
      "/api/other",
    ]) {
      expect((await handle(request(path, { method: "POST" }))).status).toBe(
        404,
      );
    }
    expect(openRuntime).not.toHaveBeenCalled();
  });

  it("asks Google which account to use every time", async () => {
    const { handle } = createTestHandler();

    const response = await handle(
      request("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google" }),
      }),
    );

    const { url } = (await response.json()) as { url: string };
    expect(new URL(url).searchParams.get("prompt")).toBe("select_account");
  });

  it("asks for Calendar at sign-in, with no refresh token and no earlier grants", async () => {
    const { handle } = createTestHandler();

    const response = await handle(
      request("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google" }),
      }),
    );

    const { url } = (await response.json()) as { url: string };
    const parameters = new URL(url).searchParams;
    expect(parameters.get("scope")?.split(" ")).toContain(calendarScope);
    expect(parameters.has("access_type")).toBe(false);
    expect(parameters.has("include_granted_scopes")).toBe(false);
  });

  it("starts the Calendar test for the signed-in account", async () => {
    const { auth, handle, calendar } = createTestHandler();
    const ada = await signInTestAccount(auth);
    calendar.store.googleAccounts.set(ada.user.id, "google-sub-1");

    const signedIn = await handle(
      request("/api/calendar/test-appointment", {
        method: "POST",
        headers: { cookie: ada.cookie, "Content-Type": "application/json" },
        body: "{}",
      }),
    );
    const signedOut = await handle(
      request("/api/calendar/test-appointment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }),
    );

    expect(signedIn.status).toBe(200);
    const { url } = (await signedIn.json()) as { url: string };
    expect(new URL(url).searchParams.get("login_hint")).toBe("google-sub-1");
    expect(signedIn.headers.get("Set-Cookie")).toContain(
      "abodeo_calendar_grant=",
    );
    expect(signedOut.status).toBe(401);
  });

  it("reports the Calendar test as unavailable when sign-in is not configured", async () => {
    const handle = createAccountRequestHandler(
      () => undefined,
      () => false,
    );

    const start = await handle(
      request("/api/calendar/test-appointment", { method: "POST" }),
    );
    const callback = await handle(request("/api/calendar/callback?code=c"));
    const other = await handle(request("/api/calendar/other"));

    expect(start.status).toBe(503);
    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toBe(
      `${testBaseUrl}/dashboard?calendar=failed`,
    );
    expect(other.status).toBe(404);
  });

  it("asks Google only for sign-in's own permissions and returns to the dashboard, whatever the page asks", async () => {
    const { handle, rows } = createTestHandler();

    const response = await handle(
      request("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          scopes: ["https://www.googleapis.com/auth/calendar"],
          callbackURL: "https://elsewhere.example/",
          errorCallbackURL: "https://elsewhere.example/",
          requestSignUp: true,
        }),
      }),
    );

    expect(response.status).toBe(200);
    const { url } = (await response.json()) as { url: string };
    const google = new URL(url);
    expect(google.origin).toBe("https://accounts.google.com");
    expect(google.searchParams.get("scope")?.split(" ").sort()).toEqual(
      ["email", "openid", "profile", calendarScope].sort(),
    );
    expect(google.searchParams.get("redirect_uri")).toBe(
      `${testBaseUrl}/api/auth/callback/google`,
    );
    const saved = JSON.stringify(rows.auth_verification);
    expect(saved).toContain('\\"callbackURL\\":\\"/dashboard\\"');
    expect(saved).toContain('\\"errorURL\\":\\"/dashboard\\"');
    expect(saved).not.toContain("elsewhere");
  });

  it("reads and changes only the signed-in account's profile", async () => {
    const { auth, handle, names } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const grace = await signInTestAccount(auth, {
      name: "Grace Hopper",
      email: "grace@example.com",
      sub: "google-sub-2",
    });
    names.set(grace.user.id, "Grace");

    const read = await handle(
      request(`/api/account/profile?userId=${grace.user.id}`, {
        headers: { cookie: ada.cookie },
      }),
    );
    expect(await read.json()).toEqual({ preferredName: null });

    const write = await handle(
      putProfile(
        ada.cookie,
        { preferredName: "  Ada  ", userId: grace.user.id },
        `?userId=${grace.user.id}`,
      ),
    );
    expect(await write.json()).toEqual({ preferredName: "Ada" });
    expect(names.get(ada.user.id)).toBe("Ada");
    expect(names.get(grace.user.id)).toBe("Grace");

    const cleared = await handle(
      putProfile(ada.cookie, { preferredName: null }),
    );
    expect(await cleared.json()).toEqual({ preferredName: null });
    expect(names.has(ada.user.id)).toBe(false);
  });

  it("refuses profile requests without a valid sign-in", async () => {
    const { auth, handle, names } = createTestHandler();
    const ada = await signInTestAccount(auth);

    const withNoCookie = await handle(request("/api/account/profile"));
    const withForgedCookie = await handle(
      request("/api/account/profile", {
        headers: { cookie: ada.cookie.replace(/.{6}$/, "AAAAAA") },
      }),
    );
    const writeWithNoCookie = await handle(
      putProfile("", { preferredName: "Mallory", userId: ada.user.id }),
    );

    expect(withNoCookie.status).toBe(401);
    expect(withForgedCookie.status).toBe(401);
    expect(writeWithNoCookie.status).toBe(401);
    expect(names.size).toBe(0);
  });

  it("drops Google's Calendar token cookie on signing out, and reaches the appointment endpoints only when signed in", async () => {
    const { auth, handle } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const connection = (headers: Record<string, string>) =>
      handle(request("/api/calendar/connection", { headers }));

    expect((await connection({ "X-Abodeo-Account": ada.user.id })).status).toBe(
      401,
    );
    const signedIn = await connection({
      cookie: ada.cookie,
      "X-Abodeo-Account": ada.user.id,
    });
    expect(signedIn.status).toBe(200);
    expect(await signedIn.json()).toEqual({ ready: false });

    const signOut = await handle(
      request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: ada.cookie },
      }),
    );
    const cleared = signOut.headers
      .getSetCookie()
      .find((value) => value.startsWith("abodeo_calendar_token="));
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("Path=/api/calendar");
  });

  it("refuses a profile request that uses a session after signing out", async () => {
    const { auth, handle } = createTestHandler();
    const ada = await signInTestAccount(auth);

    const signOut = await handle(
      request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: ada.cookie },
      }),
    );
    expect(signOut.status).toBe(200);

    const after = await handle(
      request("/api/account/profile", { headers: { cookie: ada.cookie } }),
    );
    expect(after.status).toBe(401);
  });

  it("reaches only the signed-in account's projects, and none after signing out", async () => {
    const { auth, handle, projectStore } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const grace = await signInTestAccount(auth, {
      name: "Grace Hopper",
      email: "grace@example.com",
      sub: "google-sub-2",
    });
    const projectRequest = (
      who: typeof ada,
      path: string,
      init: RequestInit = {},
    ) =>
      request(path, {
        ...init,
        headers: {
          cookie: who.cookie,
          "X-Abodeo-Account": who.user.id,
          "Content-Type": "application/json",
          ...init.headers,
        },
      });

    const created = await handle(
      projectRequest(ada, "/api/projects", {
        method: "POST",
        body: JSON.stringify({
          id: "p1",
          userId: grace.user.id,
          fields: {
            title: "Ada's shed",
            notes: "",
            assignee: "andy",
            dueDate: null,
            tasks: [],
          },
        }),
      }),
    );
    expect(created.status).toBe(200);
    expect([...projectStore.accounts.keys()]).toEqual([ada.user.id]);

    const graceList = await handle(projectRequest(grace, "/api/projects"));
    expect((await graceList.json()).projects).toEqual([]);
    const graceRead = await handle(projectRequest(grace, "/api/projects/p1"));
    expect(graceRead.status).toBe(404);
    // Naming Ada's account does not make Grace's session Ada's.
    const pretending = await handle(
      projectRequest(grace, "/api/projects", {
        headers: { "X-Abodeo-Account": ada.user.id },
      }),
    );
    expect(pretending.status).toBe(409);

    await handle(
      request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: ada.cookie },
      }),
    );
    const after = await handle(projectRequest(ada, "/api/projects"));
    expect(after.status).toBe(401);
  });

  it("answers a project's images from the images endpoints, not the projects ones", async () => {
    const { auth, handle } = createTestHandler();
    const ada = await signInTestAccount(auth);

    const response = await handle(
      request("/api/projects/p1/images", {
        headers: { cookie: ada.cookie, "X-Abodeo-Account": ada.user.id },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(
      expect.objectContaining({ images: [] }),
    );
  });

  it("reaches only the signed-in account's people, and none after signing out", async () => {
    const { auth, handle } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const grace = await signInTestAccount(auth, {
      name: "Grace Hopper",
      email: "grace@example.com",
      sub: "google-sub-2",
    });
    const peopleRequest = (who: typeof ada, init: RequestInit = {}) =>
      request("/api/people", {
        ...init,
        headers: {
          cookie: who.cookie,
          "X-Abodeo-Account": who.user.id,
          "Content-Type": "application/json",
        },
      });

    const added = await handle(
      peopleRequest(ada, {
        method: "POST",
        body: JSON.stringify({ op: "add", id: "dora-1", name: "Dora" }),
      }),
    );
    expect(added.status).toBe(200);
    const adaList = await handle(peopleRequest(ada));
    expect((await adaList.json()).people).toEqual([
      { id: "dora-1", name: "Dora" },
    ]);
    const graceList = await handle(peopleRequest(grace));
    expect((await graceList.json()).people).toEqual([]);

    await handle(
      request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: ada.cookie },
      }),
    );
    expect((await handle(peopleRequest(ada))).status).toBe(401);
  });

  it("gives the demo activity only to Robin's account", async () => {
    const { auth, handle } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const robin = await signInTestAccount(auth, {
      name: "Robin",
      email: "Robin@Example.com",
      sub: "google-sub-2",
    });
    const read = (path: string, cookie?: string) =>
      handle(request(path, { headers: cookie ? { cookie } : {} }));

    const forRobin = await read("/api/demo/activity", robin.cookie);
    expect(forRobin.status).toBe(200);
    expect(await forRobin.json()).toEqual({ events: [demoActivityEvent] });
    expect((await read("/api/demo/activity", ada.cookie)).status).toBe(403);
    expect((await read("/api/demo/activity")).status).toBe(401);

    const access = async (cookie?: string) =>
      (await read("/api/demo/activity/access", cookie)).json();
    expect(await access(robin.cookie)).toEqual({ canView: true });
    expect(await access(ada.cookie)).toEqual({ canView: false });
    expect(await access()).toEqual({ canView: false });
  });

  it("refuses a profile change that is not JSON or not a valid name", async () => {
    const { auth, handle } = createTestHandler();
    const ada = await signInTestAccount(auth);

    const asForm = await handle(
      request("/api/account/profile", {
        method: "PUT",
        headers: {
          cookie: ada.cookie,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "preferredName=Ada",
      }),
    );
    const tooLong = await handle(
      putProfile(ada.cookie, { preferredName: "x".repeat(51) }),
    );
    const blank = await handle(putProfile(ada.cookie, { preferredName: "  " }));

    expect([asForm.status, tooLong.status, blank.status]).toEqual([
      400, 400, 400,
    ]);
  });

  it("records each sign-in, and keeps it after signing out", async () => {
    const { auth, handle, signIns } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const grace = await signInTestAccount(auth, {
      name: "Grace Hopper",
      email: "grace@example.com",
      sub: "google-sub-2",
    });

    await handle(
      request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: ada.cookie },
      }),
    );

    expect(signIns).toEqual([ada.user.id, grace.user.id]);
  });

  it("records a visit with no sign-in, taking the label from the cookie", async () => {
    const { handle, visits } = createTestHandler();

    const response = await handle(
      request("/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "abodeo_label=Andrew",
        },
        body: '{"welcome":true}',
      }),
    );

    expect(response.status).toBe(204);
    expect(visits).toEqual([
      {
        label: "Andrew",
        word: "",
        welcome: true,
        isBot: false,
        country: "",
        city: "",
      },
    ]);
  });

  it("records activity for the signed-in account, and none after signing out", async () => {
    const { auth, handle, activity } = createTestHandler();
    const ada = await signInTestAccount(auth);
    const postActivity = () =>
      handle(
        request("/api/account/activity", {
          method: "POST",
          headers: { cookie: ada.cookie, "Content-Type": "application/json" },
          body: "{}",
        }),
      );

    expect((await postActivity()).status).toBe(204);
    await handle(
      request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: ada.cookie },
      }),
    );
    expect((await postActivity()).status).toBe(401);

    expect(activity).toEqual([ada.user.id]);
  });

  it("closes the database after each request", async () => {
    const { handle, close } = createTestHandler();

    await handle(request("/api/auth/get-session"));

    expect(close).toHaveBeenCalledOnce();
  });

  it("reports sign-in as unavailable when the account store fails", async () => {
    const reportFailure = vi.fn();
    const handle = createAccountRequestHandler(
      () => ({
        handleDemoRequest: async () => new Response(null),
        seed: createMemoryDemoSeedStore(),
        ignoredLabels: [],
        handleAuthRequest: async () => {
          throw Object.assign(new Error("postgres://secret refused"), {
            code: "ECONNREFUSED",
          });
        },
        readSessionUserId: async () => undefined,
        readSessionEmail: async () => undefined,
        demoActivity: { readAll: async () => [] },
        demoActivityEmail: undefined,
        profiles: createMemoryProfileStore().store,
        history: createMemoryHistory().history,
        visits: createMemoryVisits().dependencies,
        projects: createMemoryProjectStore().store,
        people: createMemoryPeopleStore(),
        images: createMemoryImageStore().store,
        calendar: createFakeCalendarDependencies().dependencies,
        seedAppointments: createFakeCalendarDependencies().dependencies,
        signIn: {},
        close: async () => {},
      }),
      () => true,
      reportFailure,
    );

    const response = await handle(request("/api/auth/get-session"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(reportFailure).toHaveBeenCalledWith("ECONNREFUSED");
  });

  it("answers without waiting for a database that does not close", async () => {
    vi.useFakeTimers();
    try {
      const handle = createAccountRequestHandler(
        () => ({
          handleDemoRequest: async () => new Response(null),
          seed: createMemoryDemoSeedStore(),
          ignoredLabels: [],
          handleAuthRequest: async () => Response.json(null),
          readSessionUserId: async () => undefined,
          readSessionEmail: async () => undefined,
          demoActivity: { readAll: async () => [] },
          demoActivityEmail: undefined,
          profiles: createMemoryProfileStore().store,
          history: createMemoryHistory().history,
          visits: createMemoryVisits().dependencies,
          projects: createMemoryProjectStore().store,
          people: createMemoryPeopleStore(),
          images: createMemoryImageStore().store,
          calendar: createFakeCalendarDependencies().dependencies,
          seedAppointments: createFakeCalendarDependencies().dependencies,
          signIn: {},
          close: () => new Promise(() => {}),
        }),
        () => true,
      );

      const response = handle(request("/api/auth/get-session"));
      await vi.advanceTimersByTimeAsync(1000);

      expect((await response).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("handleProfileRequest", () => {
  it("reports the profile as unavailable when the store does not answer", async () => {
    const reportFailure = vi.fn();

    const response = await handleProfileRequest(
      request("/api/account/profile"),
      {
        readSessionUserId: async () => "ada",
        store: { read: () => new Promise(() => {}), write: async () => {} },
        timeout: 10,
        reportFailure,
      },
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(reportFailure).toHaveBeenCalledWith(undefined);
  });

  it("reports the profile as unavailable when the session lookup does not answer", async () => {
    const response = await handleProfileRequest(
      request("/api/account/profile"),
      {
        readSessionUserId: () => new Promise(() => {}),
        store: createMemoryProfileStore().store,
        timeout: 10,
        reportFailure: () => {},
      },
    );

    expect(response.status).toBe(503);
  });
});

describe("listenForPoolErrors", () => {
  it("reports only the error code and does not throw", () => {
    const pool = new EventEmitter();
    const reportFailure = vi.fn();
    listenForPoolErrors(pool as never, reportFailure);
    expect(() =>
      pool.emit(
        "error",
        Object.assign(new Error("secret host"), { code: "57P01" }),
      ),
    ).not.toThrow();
    expect(reportFailure).toHaveBeenCalledWith("57P01");
  });

  it("reports no code for an error without one", () => {
    const pool = new EventEmitter();
    const reportFailure = vi.fn();
    listenForPoolErrors(pool as never, reportFailure);
    pool.emit("error", new Error("Unhandled error"));
    expect(reportFailure).toHaveBeenCalledWith(undefined);
  });
});

describe("Google's return to sign-in", () => {
  const now = Date.now();
  const allowed: SignInCapture = {
    calendarToken: { accessToken: "calendar-token", expiresAt: now + 3600_000 },
    userId: "ada",
  };

  // Better Auth's answer to Google's return, once the sign-in has learned
  // what is in capture.
  async function returnFromGoogle(answer: Response, capture: SignInCapture) {
    const signIn: SignInCapture = {};
    const handle = createAccountRequestHandler(
      () => ({
        handleDemoRequest: async () => new Response(null),
        seed: createMemoryDemoSeedStore(),
        ignoredLabels: [],
        handleAuthRequest: async () => {
          Object.assign(signIn, capture);
          return answer;
        },
        readSessionUserId: async () => undefined,
        readSessionEmail: async () => undefined,
        demoActivity: { readAll: async () => [] },
        demoActivityEmail: undefined,
        profiles: createMemoryProfileStore().store,
        history: createMemoryHistory().history,
        visits: createMemoryVisits().dependencies,
        projects: createMemoryProjectStore().store,
        people: createMemoryPeopleStore(),
        images: createMemoryImageStore().store,
        calendar: createFakeCalendarDependencies().dependencies,
        seedAppointments: createFakeCalendarDependencies().dependencies,
        signIn,
        close: async () => {},
      }),
      () => true,
      () => {},
    );
    return handle(request("/api/auth/callback/google?code=c&state=s"));
  }

  function redirect(location: string) {
    return new Response(null, {
      status: 302,
      headers: { Location: location, "Set-Cookie": "session=abc; Path=/" },
    });
  }

  function readTokenCookie(response: Response) {
    return response.headers
      .getSetCookie()
      .find((value) => value.startsWith("abodeo_calendar_token="));
  }

  it("keeps the Calendar token when Calendar was allowed", async () => {
    const response = await returnFromGoogle(
      redirect(`${testBaseUrl}/dashboard`),
      allowed,
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`${testBaseUrl}/dashboard`);
    expect(response.headers.getSetCookie()).toContain("session=abc; Path=/");
    const cookie = readTokenCookie(response);
    expect(cookie).toContain("Path=/api/calendar");
    const value = cookie?.split(";")[0] ?? null;
    expect(await readCalendarToken(value, testSecret, "ada", now)).toEqual(
      expect.objectContaining({ accessToken: "calendar-token" }),
    );
  });

  it("keeps the token when the dashboard address is relative", async () => {
    const response = await returnFromGoogle(redirect("/dashboard"), allowed);

    expect(readTokenCookie(response)).toBeDefined();
  });

  it("keeps no token when Calendar was declined", async () => {
    const response = await returnFromGoogle(
      redirect(`${testBaseUrl}/dashboard`),
      { userId: "ada" },
    );

    expect(readTokenCookie(response)).toBeUndefined();
    expect(response.headers.getSetCookie()).toContain("session=abc; Path=/");
  });

  it("keeps no token when sign-in returns with an error", async () => {
    const response = await returnFromGoogle(
      redirect(`${testBaseUrl}/dashboard?error=access_denied`),
      allowed,
    );

    expect(readTokenCookie(response)).toBeUndefined();
  });

  it("keeps no token when Better Auth answers with an error page", async () => {
    const response = await returnFromGoogle(
      new Response(null, { status: 500 }),
      allowed,
    );

    expect(response.headers.get("Location")).toBe(
      `${testBaseUrl}/dashboard?error=unavailable`,
    );
    expect(readTokenCookie(response)).toBeUndefined();
  });
});

describe("createDemoRequestHandler", () => {
  it("answers 503 when sign-in is not configured", async () => {
    const handle = createDemoRequestHandler(() => undefined);
    const response = await handle(new Request(`${testBaseUrl}/demo`));
    expect(response.status).toBe(503);
  });

  it("refuses a method other than GET", async () => {
    const handle = createDemoRequestHandler(() => undefined);
    const response = await handle(
      new Request(`${testBaseUrl}/demo`, { method: "POST" }),
    );
    expect(response.status).toBe(405);
  });
});
