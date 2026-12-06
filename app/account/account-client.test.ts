import { describe, expect, it, vi } from "vitest";

import { reportDemoEvent, reportVisit, saveSeed } from "./account-client";

// The kind of event in the report sent by a fetch call.
function readKindSent(fetchFn: ReturnType<typeof vi.fn>, call: number) {
  const [, init] = fetchFn.mock.calls[call] as [string, RequestInit];
  return (JSON.parse(String(init.body)) as { kind: string }).kind;
}

describe("reportDemoEvent", () => {
  it("sends each report only after the one before it is answered, so they are saved in order", async () => {
    const answers: Array<() => void> = [];
    const fetchFn = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answers.push(() => resolve(new Response(null, { status: 204 })));
        }),
    );
    const start = reportDemoEvent(
      { kind: "tour_start" },
      fetchFn,
      "/dashboard",
    );
    const step = reportDemoEvent(
      { kind: "step", stepNumber: 1, stepCount: 12, stepName: "Welcome" },
      fetchFn,
      "/dashboard",
    );
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    expect(readKindSent(fetchFn, 0)).toBe("tour_start");
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchFn).toHaveBeenCalledTimes(1);
    answers[0]();
    await start;
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(2));
    expect(readKindSent(fetchFn, 1)).toBe("step");
    answers[1]();
    await step;
  });

  it("goes on to the next report when one fails", async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(new Response(null, { status: 204 }));
    void reportDemoEvent({ kind: "tour_start" }, fetchFn, "/dashboard");
    await reportDemoEvent({ kind: "tour_finished" }, fetchFn, "/dashboard");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(readKindSent(fetchFn, 1)).toBe("tour_finished");
  });

  it("posts the event and the page it happened on, with keepalive", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    await reportDemoEvent(
      { kind: "click", target: 'button "Next"' },
      fetchFn,
      "/dashboard",
    );
    const [path, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/demo/event");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect(init.body).toBe(
      JSON.stringify({
        kind: "click",
        target: 'button "Next"',
        page: "/dashboard",
      }),
    );
  });
});

describe("reportVisit", () => {
  it("posts the welcome flag with keepalive, so leaving the page does not cancel it", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    await reportVisit(true, fetchFn);
    const [path, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/visit");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect(init.body).toBe(JSON.stringify({ welcome: true }));
  });

  it("fails when the server does not accept the visit", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 503 }));
    await expect(reportVisit(false, fetchFn)).rejects.toThrow();
  });
});

describe("saveSeed", () => {
  it("sends the browser's time zone, in which a date that has gone is refused (AD #198)", async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 422 }));
    expect(await saveSeed(fetchFn, "Europe/Zurich")).toBe("past-date");
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      timeZone: "Europe/Zurich",
    });
  });
});
