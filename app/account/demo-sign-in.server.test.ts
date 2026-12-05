// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { SignInCapture } from "./account-auth.server";
import { demoAccountEmail } from "./account-api";
import { readCalendarDueZone, respondWithDemoSignIn } from "./demo-sign-in.server";
import {
  createTestAuth,
  signInTestAccount,
  testBaseUrl,
} from "./test-account.server";

describe("respondWithDemoSignIn", () => {
  it("signs in as the demo account and sends a new visitor to the welcome screen", async () => {
    const { auth } = createTestAuth();
    const { user } = await signInTestAccount(auth, {
      email: demoAccountEmail,
      sub: "demo-sub",
    });
    const response = await respondWithDemoSignIn(
      new Request(`${testBaseUrl}/demo?zone=UTC`),
      auth,
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`${testBaseUrl}/?demo`);
    const cookie = response.headers.get("Set-Cookie") ?? "";
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookie.split(";")[0] }),
    });
    expect(session?.user.id).toBe(user.id);
  });

  it("ignores an email or user in the address", async () => {
    const { auth } = createTestAuth();
    const { user: demo } = await signInTestAccount(auth, {
      email: demoAccountEmail,
      sub: "demo-sub",
    });
    await signInTestAccount(auth, { email: "other@example.com", sub: "other" });
    const response = await respondWithDemoSignIn(
      new Request(
        `${testBaseUrl}/demo?zone=UTC&email=other@example.com&user=other&label=Acme`,
      ),
      auth,
    );
    const cookie = response.headers.get("Set-Cookie") ?? "";
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookie.split(";")[0] }),
    });
    expect(session?.user.id).toBe(demo.id);
  });

  it("gives 404 when the demo account does not exist", async () => {
    const { auth } = createTestAuth();
    const response = await respondWithDemoSignIn(
      new Request(`${testBaseUrl}/demo?zone=UTC`),
      auth,
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });

  describe("label and random word", () => {
    async function openDemo(address: string, cookie?: string) {
      const { auth } = createTestAuth();
      await signInTestAccount(auth, { email: demoAccountEmail, sub: "demo" });
      const capture: SignInCapture = {};
      const response = await respondWithDemoSignIn(
        new Request(`${testBaseUrl}${address}`, {
          headers: cookie ? { Cookie: cookie } : {},
        }),
        auth,
        capture,
      );
      const cookies = response.headers.getSetCookie();
      const value = (name: string) =>
        cookies.find((c) => c.startsWith(`${name}=`))?.split(";")[0];
      return { capture, value };
    }

    it("marks the next site visit as a demo entry, new or returning (AD #140)", async () => {
      const first = await openDemo("/demo?zone=UTC&label=Acme");
      expect(first.value("abodeo_demo_entry")).toBe("abodeo_demo_entry=new");
      const again = await openDemo(
        "/demo?zone=UTC&label=Acme",
        first.value("abodeo_visitor"),
      );
      expect(again.value("abodeo_demo_entry")).toBe(
        "abodeo_demo_entry=returning",
      );
    });

    it("gives a new visitor a word and keeps the label from the address", async () => {
      const { capture, value } = await openDemo("/demo?zone=UTC&label=Moodys");
      expect(capture.demoUsage?.label).toBe("Moodys");
      expect(capture.demoUsage?.word).toMatch(/^[a-z]{8}$/);
      expect(value("abodeo_label")).toBe("abodeo_label=Moodys");
      expect(value("abodeo_visitor")).toBe(
        `abodeo_visitor=${capture.demoUsage?.word}`,
      );
    });

    it("keeps the same word when the label changes", async () => {
      const first = await openDemo("/demo?zone=UTC&label=Moodys");
      const word = first.capture.demoUsage?.word;
      const second = await openDemo(
        "/demo?zone=UTC&label=Bob",
        `abodeo_visitor=${word}`,
      );
      expect(second.capture.demoUsage).toEqual({ label: "Bob", word });
    });

    it("uses the word as the label when the address has none, again on a second visit", async () => {
      const first = await openDemo("/demo?zone=UTC");
      const word = first.capture.demoUsage?.word;
      expect(first.capture.demoUsage?.label).toBe(word);
      const second = await openDemo("/demo?zone=UTC", `abodeo_visitor=${word}`);
      expect(second.capture.demoUsage).toEqual({ label: word, word });
    });

    it("treats an invalid label or PUBLIC as no label", async () => {
      const bad = await openDemo("/demo?zone=UTC&label=a%3Cb");
      expect(bad.capture.demoUsage?.label).toBe(bad.capture.demoUsage?.word);
      const clear = await openDemo("/demo?zone=UTC&label=public");
      expect(clear.capture.demoUsage?.label).toBe(
        clear.capture.demoUsage?.word,
      );
    });
  });

  describe("reset to the seed", () => {
    async function openDemo(
      cookie?: string,
      hasSeed = true,
      address = "/demo?zone=Pacific%2FAuckland",
    ) {
      const { auth } = createTestAuth();
      const { user } = await signInTestAccount(auth, {
        email: demoAccountEmail,
        sub: "demo",
      });
      const resets: string[] = [];
      const timeZones: string[] = [];
      const response = await respondWithDemoSignIn(
        new Request(`${testBaseUrl}${address}`, {
          headers: cookie ? { Cookie: cookie } : {},
        }),
        auth,
        {},
        async (userId, timeZone) => {
          resets.push(userId);
          timeZones.push(timeZone);
          return hasSeed;
        },
      );
      const calendarDue = response.headers
        .getSetCookie()
        .find((c) => c.startsWith("abodeo_demo_calendar="));
      return {
        response,
        resets,
        timeZones,
        userId: user.id,
        location: response.headers.get("Location"),
        calendarDue,
      };
    }

    it("resets the demo account for a new visitor, and leaves the calendar due", async () => {
      const { resets, timeZones, userId, location, calendarDue } =
        await openDemo();
      expect(resets).toEqual([userId]);
      // AD #198: in the visitor's time zone, which the calendar keeps too.
      expect(timeZones).toEqual(["Pacific/Auckland"]);
      expect(location).toBe(`${testBaseUrl}/?demo`);
      // Sent only to the request that puts the calendar back.
      expect(calendarDue).toContain("Path=/api/account/seed/calendar");
      expect(
        readCalendarDueZone(
          new Headers({ Cookie: calendarDue!.split(";")[0] }),
        ),
      ).toBe("Pacific/Auckland");
    });

    it("first asks a new visitor's browser for its time zone (AD #198)", async () => {
      const { response, resets } = await openDemo(
        undefined,
        true,
        "/demo?label=Acme",
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("text/html");
      expect(response.headers.getSetCookie()).toEqual([]);
      expect(await response.text()).toContain("location.replace");
      expect(resets).toEqual([]);
    });

    it("resets in UTC when the time zone is empty or unknown", async () => {
      const empty = await openDemo(undefined, true, "/demo?zone=");
      const unknown = await openDemo(undefined, true, "/demo?zone=Not%2FAZone");
      expect([...empty.timeZones, ...unknown.timeZones]).toEqual([
        "UTC",
        "UTC",
      ]);
      expect(empty.location).toBe(`${testBaseUrl}/?demo`);
    });

    it("does not ask a returning visitor for a time zone", async () => {
      const { location } = await openDemo(
        "abodeo_visitor=abcdefgh",
        true,
        "/demo",
      );
      expect(location).toBe(`${testBaseUrl}/dashboard`);
    });

    it("leaves the calendar alone when there is no seed to reset to", async () => {
      const { location, calendarDue } = await openDemo(undefined, false);
      expect(location).toBe(`${testBaseUrl}/?demo`);
      expect(calendarDue).toBeUndefined();
    });

    it("leaves the account as it is for a returning visitor, on the projects page", async () => {
      const { resets, location, calendarDue } = await openDemo(
        "abodeo_visitor=abcdefgh",
      );
      expect(resets).toEqual([]);
      expect(location).toBe(`${testBaseUrl}/dashboard`);
      expect(calendarDue).toBeUndefined();
    });

    it("does not reset when the demo account does not exist", async () => {
      const { auth } = createTestAuth();
      const resets: string[] = [];
      await respondWithDemoSignIn(
        new Request(`${testBaseUrl}/demo?zone=UTC`),
        auth,
        {},
        async (userId) => resets.push(userId),
      );
      expect(resets).toEqual([]);
    });
  });
});
