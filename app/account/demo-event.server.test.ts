// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  createDemoEventStore,
  formatDemoAlert,
  handleDemoEventRequest,
  readDemoEvent,
  type DemoEvent,
  type DemoEventStore,
} from "./demo-event.server";
import type { VisitAlertSettings } from "./visit-alert.server";

const settings: VisitAlertSettings = {
  apiKey: "key",
  to: "robin@example.com",
  from: "onboarding@resend.dev",
  ignoredLabels: ["robin"],
  cooldownMinutes: 0,
  hourlyLimit: 20,
};

const cookies = "abodeo_label=Acme; abodeo_visitor=qwertyui";

const event: DemoEvent = {
  label: "Acme",
  word: "qwertyui",
  kind: "step",
  stepNumber: 3,
  stepCount: 12,
  stepName: "Due date",
  page: "/dashboard",
  target: "",
};

function postEvent(
  body: unknown,
  headers: Record<string, string> = { Cookie: cookies },
) {
  return new Request("http://localhost:5173/api/demo/event", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function createFakeStore(fails = false) {
  return {
    record: vi.fn<DemoEventStore["record"]>(async () => {
      if (fails) throw new Error("down");
    }),
  };
}

const at = new Date("2026-11-28T10:00:00.000Z");
const nowhere = { country: "", city: "" };

describe("readDemoEvent", () => {
  const headers = new Headers({ Cookie: cookies });
  const read = (body: unknown) => readDemoEvent(JSON.stringify(body), headers);

  it("takes the label and word from the cookies, never the body", () => {
    expect(
      read({ kind: "click", target: 'button "Next"', label: "Other", word: "x" }),
    ).toMatchObject({ label: "Acme", word: "qwertyui", target: 'button "Next"' });
  });

  it("reads a step with its number, count and name", () => {
    expect(
      read({
        kind: "step",
        stepNumber: 3,
        stepCount: 12,
        stepName: "Due date",
        page: "/dashboard",
      }),
    ).toEqual(event);
  });

  it("refuses an entry, an unknown kind, or a body that is not an object", () => {
    expect(read({ kind: "entry_new" })).toBeUndefined();
    expect(read({ kind: "shout" })).toBeUndefined();
    expect(read([])).toBeUndefined();
    expect(readDemoEvent("not json", headers)).toBeUndefined();
  });

  it("refuses a step or skip without a valid step", () => {
    expect(read({ kind: "step" })).toBeUndefined();
    expect(read({ kind: "tour_skipped", stepNumber: 0, stepCount: 12 }))
      .toBeUndefined();
    expect(read({ kind: "step", stepNumber: 13, stepCount: 12 }))
      .toBeUndefined();
    expect(read({ kind: "step", stepNumber: 1.5, stepCount: 12 }))
      .toBeUndefined();
  });

  it("refuses text that is not text, and shortens long text", () => {
    expect(read({ kind: "click", target: 5 })).toBeUndefined();
    expect(read({ kind: "click", target: "x".repeat(500) })?.target).toHaveLength(
      200,
    );
  });

  it("keeps a step out of a click, and a target out of a step", () => {
    expect(
      read({ kind: "tour_start", stepNumber: 1, stepCount: 2, target: "x" }),
    ).toMatchObject({ stepNumber: null, stepCount: null, target: "" });
  });
});

describe("formatDemoAlert", () => {
  it("names the label and the step in the subject, and reads on its own", () => {
    const { subject, text } = formatDemoAlert(
      event,
      { country: "GB", city: "Leeds" },
      at,
    );
    expect(subject).toBe("Abodeo demo - Acme - step 3 of 12 (Due date)");
    expect(text).toBe(
      [
        "The visitor reached step 3 of 12 (Due date) of the tour.",
        "Label: Acme",
        "Visitor word: qwertyui",
        "Page: /dashboard",
        "Place: Leeds, GB",
        "Time (UTC): 2026-11-28T10:00:00.000Z",
      ].join("\n"),
    );
  });

  it("names the step a skip happened at", () => {
    expect(
      formatDemoAlert({ ...event, kind: "tour_skipped" }, nowhere, at).subject,
    ).toBe("Abodeo demo - Acme - skipped the tour at step 3 of 12 (Due date)");
  });

  it("words each other kind", () => {
    const subject = (kind: DemoEvent["kind"]) =>
      formatDemoAlert({ ...event, kind }, nowhere, at).subject;
    expect(subject("entry_new")).toBe("Abodeo demo - Acme - opened the demo");
    expect(subject("entry_returning")).toBe(
      "Abodeo demo - Acme - came back to the demo",
    );
    expect(subject("tour_start")).toBe("Abodeo demo - Acme - started the tour");
    expect(subject("tour_restart")).toBe(
      "Abodeo demo - Acme - restarted the tour",
    );
    expect(subject("tour_finished")).toBe(
      "Abodeo demo - Acme - finished the tour",
    );
  });

  it("says where nothing is known", () => {
    const { text } = formatDemoAlert(
      { ...event, label: "", word: "", page: "" },
      nowhere,
      at,
    );
    expect(text).toContain("Label: none");
    expect(text).toContain("Visitor word: none");
    expect(text).toContain("Page: unknown");
    expect(text).toContain("Place: unknown");
  });
});

describe("handleDemoEventRequest", () => {
  const step = {
    kind: "step",
    stepNumber: 3,
    stepCount: 12,
    stepName: "Due date",
    page: "/dashboard",
  };

  it("records and emails a step, with no cooldown", async () => {
    const store = createFakeStore();
    const sendAlert = vi.fn(async () => {});
    for (let i = 0; i < 2; i++) {
      const response = await handleDemoEventRequest(postEvent(step), {
        store,
        alerts: settings,
        sendAlert,
      });
      expect(response.status).toBe(204);
    }
    expect(store.record).toHaveBeenCalledWith(event);
    expect(sendAlert).toHaveBeenCalledTimes(2);
    expect(sendAlert.mock.calls[0]).toMatchObject([
      settings,
      { subject: "Abodeo demo - Acme - step 3 of 12 (Due date)" },
    ]);
  });

  it("records a click without emailing it", async () => {
    const store = createFakeStore();
    const sendAlert = vi.fn(async () => {});
    await handleDemoEventRequest(
      postEvent({ kind: "click", target: 'button "Next"' }),
      { store, alerts: settings, sendAlert },
    );
    expect(store.record).toHaveBeenCalledTimes(1);
    expect(sendAlert).not.toHaveBeenCalled();
  });

  it("records Robin's own label without emailing it, and emails any other", async () => {
    const store = createFakeStore();
    const sendAlert = vi.fn(async () => {});
    await handleDemoEventRequest(
      postEvent(step, { Cookie: "abodeo_label=Robin" }),
      { store, alerts: settings, sendAlert },
    );
    expect(store.record).toHaveBeenCalledTimes(1);
    expect(sendAlert).not.toHaveBeenCalled();
    await handleDemoEventRequest(
      postEvent(step, { Cookie: "abodeo_label=Test" }),
      { store, alerts: settings, sendAlert },
    );
    expect(sendAlert).toHaveBeenCalledTimes(1);
  });

  it("records without emailing where alerts are not set up", async () => {
    const store = createFakeStore();
    const response = await handleDemoEventRequest(postEvent(step), {
      store,
      alerts: undefined,
    });
    expect(response.status).toBe(204);
    expect(store.record).toHaveBeenCalledTimes(1);
  });

  it("still records when the email fails", async () => {
    const store = createFakeStore();
    const reportFailure = vi.fn();
    const response = await handleDemoEventRequest(postEvent(step), {
      store,
      alerts: settings,
      sendAlert: async () => {
        throw new Error("down");
      },
      reportFailure,
    });
    expect(response.status).toBe(204);
    expect(store.record).toHaveBeenCalledTimes(1);
    expect(reportFailure).toHaveBeenCalledTimes(1);
  });

  it("gives 503 and sends no email when the record fails", async () => {
    const sendAlert = vi.fn(async () => {});
    const response = await handleDemoEventRequest(postEvent(step), {
      store: createFakeStore(true),
      alerts: settings,
      sendAlert,
      reportFailure: () => {},
    });
    expect(response.status).toBe(503);
    expect(sendAlert).not.toHaveBeenCalled();
  });

  it("refuses anything but a JSON POST of a valid event", async () => {
    const store = createFakeStore();
    const dependencies = { store, alerts: settings };
    expect(
      (
        await handleDemoEventRequest(
          new Request("http://localhost:5173/api/demo/event"),
          dependencies,
        )
      ).status,
    ).toBe(405);
    expect(
      (
        await handleDemoEventRequest(
          postEvent(step, { "Content-Type": "text/plain" }),
          dependencies,
        )
      ).status,
    ).toBe(400);
    expect(
      (await handleDemoEventRequest(postEvent({ kind: "shout" }), dependencies))
        .status,
    ).toBe(400);
    expect(store.record).not.toHaveBeenCalled();
  });
});

describe("createDemoEventStore", () => {
  it("inserts one row with every field", async () => {
    const query = vi.fn(async () => ({ rows: [] }));
    await createDemoEventStore({ query }).record(event);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("insert into demo_event"),
      ["Acme", "qwertyui", "step", 3, 12, "Due date", "/dashboard", ""],
    );
  });
});
