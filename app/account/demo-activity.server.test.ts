// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { demoAccountEmail } from "./account-api";
import {
  canViewDemoActivity,
  createDemoActivityStore,
  handleDemoActivityAccessRequest,
  handleDemoActivityRequest,
  readDemoActivityEmail,
  type DemoActivityStore,
} from "./demo-activity.server";
import type { DemoActivityEvent } from "./demo-activity";
import type { Queryable } from "../server/database.server";

const robin = "robin@example.com";

const event: DemoActivityEvent = {
  id: 7,
  occurredAt: "2026-11-28T10:00:00.000Z",
  label: "Acme",
  word: "qwertyui",
  kind: "step",
  stepNumber: 3,
  stepCount: 12,
  stepName: "Due date",
  page: "/dashboard",
  target: "",
};

function get(path = "/api/demo/activity", method = "GET") {
  return new Request(`http://localhost:5173${path}`, { method });
}

// Robin signed in and allowed, unless the options say otherwise. An option given
// as undefined means none, so it is not defaulted.
function createDependencies(
  options: {
    email?: string | undefined;
    allowedEmail?: string | undefined;
    fails?: boolean;
  } = {},
) {
  const { email, allowedEmail, fails } = {
    email: robin,
    allowedEmail: robin,
    fails: false,
    ...options,
  };
  const store: DemoActivityStore = {
    readAll: vi.fn(async () => {
      if (fails) throw Object.assign(new Error("down"), { code: "ECONNRESET" });
      return [event];
    }),
  };
  return {
    readSessionEmail: async () => email,
    allowedEmail,
    store,
    reportFailure: vi.fn(),
  };
}

describe("readDemoActivityEmail", () => {
  it("reads the setting in lower case, and nothing when it is empty", () => {
    expect(readDemoActivityEmail({ DEMO_ACTIVITY_EMAIL: " Robin@Example.com " })).toBe(
      robin,
    );
    expect(readDemoActivityEmail({ DEMO_ACTIVITY_EMAIL: " " })).toBeUndefined();
    expect(readDemoActivityEmail({})).toBeUndefined();
  });
});

describe("canViewDemoActivity", () => {
  it("allows only the set email, whatever its case", () => {
    expect(canViewDemoActivity("Robin@Example.com", robin)).toBe(true);
    expect(canViewDemoActivity(demoAccountEmail, robin)).toBe(false);
    expect(canViewDemoActivity(undefined, robin)).toBe(false);
    expect(canViewDemoActivity(robin, undefined)).toBe(false);
  });
});

describe("handleDemoActivityRequest", () => {
  it("gives Robin every event", async () => {
    const response = await handleDemoActivityRequest(get(), createDependencies());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ events: [event] });
  });

  it("gives nothing to anyone else, without reading the events", async () => {
    for (const [options, status] of [
      [{ email: undefined }, 401],
      [{ email: demoAccountEmail }, 403],
      [{ email: "someone@example.com" }, 403],
      [{ allowedEmail: undefined }, 403],
    ] as const) {
      const dependencies = createDependencies(options);
      const response = await handleDemoActivityRequest(get(), dependencies);
      expect(response.status).toBe(status);
      expect(dependencies.store.readAll).not.toHaveBeenCalled();
    }
  });

  it("refuses a method other than GET", async () => {
    const response = await handleDemoActivityRequest(
      get("/api/demo/activity", "POST"),
      createDependencies(),
    );
    expect(response.status).toBe(405);
  });

  it("reports only the error code when the events cannot be read", async () => {
    const dependencies = createDependencies({ fails: true });
    const response = await handleDemoActivityRequest(get(), dependencies);
    expect(response.status).toBe(503);
    expect(dependencies.reportFailure).toHaveBeenCalledWith("ECONNRESET");
  });
});

describe("handleDemoActivityAccessRequest", () => {
  it("says whether the signed-in account may see the events", async () => {
    const canView = async (options: Parameters<typeof createDependencies>[0]) =>
      (
        await handleDemoActivityAccessRequest(
          get("/api/demo/activity/access"),
          createDependencies(options),
        )
      ).json();
    expect(await canView({})).toEqual({ canView: true });
    expect(await canView({ email: demoAccountEmail })).toEqual({
      canView: false,
    });
    expect(await canView({ email: undefined })).toEqual({ canView: false });
  });
});

describe("createDemoActivityStore", () => {
  it("reads every event oldest first, as the page expects", async () => {
    const query = vi.fn<Queryable["query"]>(async () => ({
      rows: [
        {
          id: "7",
          occurred_at: new Date(event.occurredAt),
          label: "Acme",
          visitor_word: "qwertyui",
          kind: "step",
          step_number: 3,
          step_count: 12,
          step_name: "Due date",
          page: "/dashboard",
          target: "",
        },
      ],
    }));
    const events = await createDemoActivityStore({ query }).readAll();
    expect(events).toEqual([event]);
    expect(query.mock.calls[0][0]).toMatch(/order by occurred_at, id/);
  });
});
