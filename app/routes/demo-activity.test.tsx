// The demo activity page (AD #141), with the account and demo activity
// endpoints stood in for by a fake fetch.
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import DemoActivity from "./demo-activity";
import type { DemoActivityEvent } from "../account/demo-activity";
import { withAppLayout } from "../test-routes";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let nextId = 1;

function event(
  minute: number,
  kind: DemoActivityEvent["kind"],
  more: Partial<DemoActivityEvent> = {},
): DemoActivityEvent {
  return {
    id: nextId++,
    occurredAt: new Date(Date.UTC(2026, 10, 28, 10, minute)).toISOString(),
    label: "Moodys",
    word: "qwertyui",
    kind,
    stepNumber: null,
    stepCount: null,
    stepName: "",
    page: "/dashboard",
    target: "",
    ...more,
  };
}

const events = [
  event(0, "entry_new", { page: "/?demo" }),
  event(1, "tour_start"),
  event(2, "step", { stepNumber: 1, stepCount: 12, stepName: "Welcome" }),
  event(3, "step", { stepNumber: 2, stepCount: 12, stepName: "Add project" }),
  event(4, "tour_skipped", {
    stepNumber: 2,
    stepCount: 12,
    stepName: "Add project",
  }),
  event(5, "click", { target: 'button "Add project"' }),
  event(50, "entry_returning", { label: "Bob" }),
];

function fakeServer({
  status = 200,
  isSignedIn = true,
  storedEvents = events,
}: {
  status?: number;
  isSignedIn?: boolean;
  storedEvents?: DemoActivityEvent[];
} = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) => {
      switch (path) {
        case "/api/account/status":
          return Response.json({ configured: true });
        case "/api/auth/get-session":
          return Response.json(
            isSignedIn
              ? {
                  user: {
                    id: "robin",
                    name: "Robin",
                    email: "robin@example.com",
                  },
                  session: { expiresAt: new Date(Date.now() + 86_400_000) },
                }
              : null,
          );
        case "/api/account/profile":
          return Response.json({ preferredName: null });
        case "/api/demo/activity/access":
          return Response.json({ canView: status === 200 });
        case "/api/demo/activity":
          return status === 200
            ? Response.json({ events: storedEvents })
            : Response.json({ error: "not_allowed" }, { status });
      }
      return new Response(null, { status: 404 });
    }),
  );
}

async function renderPage() {
  const Stub = createRoutesStub(
    withAppLayout([{ path: "/demo-activity", Component: DemoActivity }]),
  );
  render(<Stub initialEntries={["/demo-activity"]} />);
  for (let i = 0; i < 5; i++) await act(async () => {});
}

describe("DemoActivity", () => {
  it("shows Robin each visitor's visits, with the tour and every event", async () => {
    fakeServer();
    await renderPage();

    const visitor = screen
      .getByRole("heading", { name: "qwertyui - Moodys, then Bob" })
      .closest("article") as HTMLElement;
    const visits = within(visitor).getAllByRole("table");
    expect(visits).toHaveLength(2);
    expect(within(visitor).getByText(/New visitor/)).toBeTruthy();
    expect(within(visitor).getByText(/Returning visitor/)).toBeTruthy();
    expect(
      within(visitor).getByText(
        /furthest step 2 of 12 \(Add project\), skipped at step 2 of 12 \(Add project\)/,
      ),
    ).toBeTruthy();
    expect(
      within(visits[0]).getByText('clicked button "Add project"'),
    ).toBeTruthy();
    expect(within(visits[0]).getByText("/?demo")).toBeTruthy();
    expect(within(visits[0]).getAllByRole("row")).toHaveLength(7);
  });

  it("says so when there are no visits yet", async () => {
    fakeServer({ storedEvents: [] });
    await renderPage();
    expect(screen.getByText("No demo visits yet.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("links to itself in the menu only for Robin", async () => {
    fakeServer();
    await renderPage();
    expect(screen.getByRole("link", { name: "Demo activity" })).toBeTruthy();
  });

  it("shows anyone else nothing but who may see it", async () => {
    fakeServer({ status: 403 });
    await renderPage();
    expect(screen.getByText("Only Robin can see this page.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("link", { name: "Demo activity" })).toBeNull();
  });

  it("says so when signed out", async () => {
    fakeServer({ isSignedIn: false });
    await renderPage();
    expect(screen.getByText("Only Robin can see this page.")).toBeTruthy();
  });

  it("says so when the events cannot be read", async () => {
    fakeServer({ status: 503 });
    await renderPage();
    expect(screen.getByRole("alert").textContent).toContain(
      "could not load the demo activity",
    );
  });
});
