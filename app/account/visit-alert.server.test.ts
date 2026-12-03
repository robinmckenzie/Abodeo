// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  formatVisitAlert,
  readIgnoredLabels,
  readVisitAlertSettings,
  sendEmail,
  sendVisitAlert,
  type VisitAlert,
  type VisitAlertSettings,
} from "./visit-alert.server";

const settings: VisitAlertSettings = {
  apiKey: "re_secret",
  to: "robin@example.com",
  from: "onboarding@resend.dev",
  ignoredLabels: [],
  cooldownMinutes: 0,
  hourlyLimit: 20,
};

const alert: VisitAlert = {
  label: "",
  welcome: true,
  country: "GB",
  city: "Leeds",
  visitedAt: new Date("2026-10-26T12:00:00Z"),
};

function readInProduction(env: Record<string, string | undefined>) {
  return readVisitAlertSettings(env, "production");
}

describe("readVisitAlertSettings on a local copy (AD #201)", () => {
  const env = { RESEND_API_KEY: "k", VISIT_ALERT_TO: "robin@example.com" };

  it("is undefined unless VISIT_ALERT_LOCAL is true", () => {
    expect(readVisitAlertSettings(env, "local")).toBeUndefined();
    for (const off of ["", "false", "1", "yes"]) {
      expect(
        readVisitAlertSettings({ ...env, VISIT_ALERT_LOCAL: off }, "local"),
      ).toBeUndefined();
    }
  });

  it("reads the settings when VISIT_ALERT_LOCAL is true", () => {
    for (const on of ["true", " TRUE "]) {
      expect(
        readVisitAlertSettings({ ...env, VISIT_ALERT_LOCAL: on }, "local")?.to,
      ).toBe("robin@example.com");
    }
  });

  it("still needs the key and address when VISIT_ALERT_LOCAL is true", () => {
    expect(
      readVisitAlertSettings({ VISIT_ALERT_LOCAL: "true" }, "local"),
    ).toBeUndefined();
  });

  it("leaves production unaffected by VISIT_ALERT_LOCAL", () => {
    expect(readInProduction(env)?.to).toBe("robin@example.com");
    expect(
      readInProduction({ ...env, VISIT_ALERT_LOCAL: "false" })?.to,
    ).toBe("robin@example.com");
  });
});

describe("readVisitAlertSettings", () => {
  it("is undefined without a key or an address", () => {
    expect(readInProduction({})).toBeUndefined();
    expect(readInProduction({ RESEND_API_KEY: "k" })).toBeUndefined();
    expect(
      readInProduction({ VISIT_ALERT_TO: "robin@example.com" }),
    ).toBeUndefined();
  });

  it("uses Resend's test sender unless another is set", () => {
    const env = { RESEND_API_KEY: "k", VISIT_ALERT_TO: "robin@example.com" };
    expect(readInProduction(env)?.from).toBe("onboarding@resend.dev");
    expect(
      readInProduction({ ...env, VISIT_ALERT_FROM: "a@b.example" })?.from,
    ).toBe("a@b.example");
  });

  it("splits the ignored labels, lower case, without blanks", () => {
    expect(
      readInProduction({
        RESEND_API_KEY: "k",
        VISIT_ALERT_TO: "robin@example.com",
        VISIT_ALERT_IGNORE_LABELS: " Robin, Test ,, ",
      })?.ignoredLabels,
    ).toEqual(["robin", "test"]);
  });
});

describe("readIgnoredLabels", () => {
  it("reads the labels without Resend being set up", () => {
    expect(
      readIgnoredLabels({ VISIT_ALERT_IGNORE_LABELS: " Robin, Test " }),
    ).toEqual(["robin", "test"]);
  });

  it("is empty when none are set", () => {
    expect(readIgnoredLabels({})).toEqual([]);
  });
});

describe("readVisitAlertSettings cooldown", () => {
  const env = { RESEND_API_KEY: "k", VISIT_ALERT_TO: "robin@example.com" };

  it("is 0 (none) unless a whole number of minutes is set", () => {
    expect(readInProduction(env)?.cooldownMinutes).toBe(0);
    for (const [text, hours] of [
      ["1", 1],
      ["0", 0],
    ] as const) {
      expect(
        readInProduction({ ...env, VISIT_ALERT_COOLDOWN_MINUTES: text })
          ?.cooldownMinutes,
      ).toBe(hours);
    }
    for (const bad of ["soon", "-2", "1.5", ""]) {
      expect(
        readInProduction({ ...env, VISIT_ALERT_COOLDOWN_MINUTES: bad })
          ?.cooldownMinutes,
      ).toBe(0);
    }
  });
});

describe("readVisitAlertSettings hourly limit", () => {
  const env = { RESEND_API_KEY: "k", VISIT_ALERT_TO: "robin@example.com" };

  it("is 20 unless a whole number is set", () => {
    expect(readInProduction(env)?.hourlyLimit).toBe(20);
    expect(
      readInProduction({ ...env, VISIT_ALERT_HOURLY_LIMIT: "3" })
        ?.hourlyLimit,
    ).toBe(3);
    for (const bad of ["many", "-1", "2.5", ""]) {
      expect(
        readInProduction({ ...env, VISIT_ALERT_HOURLY_LIMIT: bad })
          ?.hourlyLimit,
      ).toBe(20);
    }
  });
});

describe("formatVisitAlert", () => {
  it("names an unknown visitor when there is no label", () => {
    const { subject, text } = formatVisitAlert(alert);
    expect(subject).toBe("Abodeo visit: Unknown visitor");
    expect(text).toContain("unknown visitor (no label)");
    expect(text).toContain("Welcome screen requested: yes");
    expect(text).toContain("Place: Leeds, GB");
    expect(text).toContain("2026-10-26T12:00:00.000Z");
  });

  it("names the label and an unknown place", () => {
    const { subject, text } = formatVisitAlert({
      ...alert,
      label: "Andrew",
      country: "",
      city: "",
    });
    expect(subject).toBe("Abodeo visit: Andrew");
    expect(text).toContain("Place: unknown");
  });
});

describe("sendVisitAlert", () => {
  it("posts the email to Resend with the key as a bearer token", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendVisitAlert(settings, alert, fetchFn);

    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer re_secret",
    );
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: "onboarding@resend.dev",
      to: ["robin@example.com"],
      subject: "Abodeo visit: Unknown visitor",
    });
  });

  it("fails with a status code, never the key, when Resend refuses", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 403 }));
    const failure = await sendVisitAlert(settings, alert, fetchFn).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe("visit_alert_403");
  });
});

describe("sendEmail", () => {
  const email = { subject: "Hello", text: "Body" };
  const refuse = (status: number, body: unknown, retryAfter?: string) =>
    new Response(JSON.stringify(body), {
      status,
      headers: retryAfter ? { "retry-after": retryAfter } : {},
    });

  it("tries once more after the wait Resend gives for its rate limit", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        refuse(429, { name: "rate_limit_exceeded" }, "1"),
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const waitFn = vi.fn(async () => {});
    await sendEmail(settings, email, fetchFn, 3000, waitFn);
    expect(waitFn).toHaveBeenCalledWith(1000);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("waits no more than 2 seconds, and fails if the second try is refused", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () =>
      refuse(429, { name: "rate_limit_exceeded" }, "30"),
    );
    const waitFn = vi.fn(async () => {});
    await expect(
      sendEmail(settings, email, fetchFn, 3000, waitFn),
    ).rejects.toThrow("visit_alert_429");
    expect(waitFn).toHaveBeenCalledWith(2000);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("does not try again when the daily or monthly quota is used up, or on other failures", async () => {
    for (const response of [
      refuse(429, { name: "daily_quota_exceeded" }, "1"),
      refuse(429, { name: "monthly_quota_exceeded" }),
      refuse(500, {}),
    ]) {
      const fetchFn = vi.fn<typeof fetch>(async () => response);
      const waitFn = vi.fn(async () => {});
      await expect(
        sendEmail(settings, email, fetchFn, 3000, waitFn),
      ).rejects.toThrow();
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(waitFn).not.toHaveBeenCalled();
    }
  });
});
