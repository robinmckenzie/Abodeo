import { describe, expect, it } from "vitest";

import {
  describeDemoEvent,
  groupDemoVisitors,
  type DemoActivityEvent,
} from "./demo-activity";

let nextId = 1;

// An event at the given minute after 10:00 UTC on 28 November 2026.
function at(
  minute: number,
  kind: DemoActivityEvent["kind"],
  more: Partial<DemoActivityEvent> = {},
): DemoActivityEvent {
  return {
    id: nextId++,
    occurredAt: new Date(Date.UTC(2026, 10, 28, 10, minute)).toISOString(),
    label: "Acme",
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

function step(minute: number, number: number, more = {}) {
  return at(minute, "step", {
    stepNumber: number,
    stepCount: 12,
    stepName: `Step ${number}`,
    ...more,
  });
}

describe("describeDemoEvent", () => {
  it("says what happened, as the emails do", () => {
    expect(describeDemoEvent(step(0, 3, { stepName: "Due date" }))).toBe(
      "step 3 of 12 (Due date)",
    );
    expect(
      describeDemoEvent(
        at(0, "tour_skipped", { stepNumber: 2, stepCount: 12, stepName: "" }),
      ),
    ).toBe("skipped the tour at step 2 of 12");
    expect(
      describeDemoEvent(at(0, "click", { target: 'button "Next"' })),
    ).toBe('clicked button "Next"');
    expect(describeDemoEvent(at(0, "entry_new"))).toBe("opened the demo");
  });
});

describe("groupDemoVisitors", () => {
  it("joins the labels one word used, in the order first seen", () => {
    const [visitor] = groupDemoVisitors([
      at(0, "entry_new", { label: "Moodys" }),
      at(1, "click", { label: "Moodys" }),
      at(2, "entry_returning", { label: "Bob" }),
      at(3, "click", { label: "Moodys" }),
    ]);
    expect(visitor.word).toBe("qwertyui");
    expect(visitor.labels).toEqual(["Moodys", "Bob"]);
    expect(visitor.visits.map((visit) => visit.labels)).toEqual([
      ["Moodys"],
      ["Bob", "Moodys"],
    ]);
  });

  it("puts the most recently active visitor first", () => {
    const visitors = groupDemoVisitors([
      at(0, "entry_new", { word: "aaaaaaaa" }),
      at(1, "entry_new", { word: "bbbbbbbb" }),
      at(2, "click", { word: "aaaaaaaa" }),
    ]);
    expect(visitors.map((visitor) => visitor.word)).toEqual([
      "aaaaaaaa",
      "bbbbbbbb",
    ]);
  });

  it("keeps events with no word together", () => {
    const visitors = groupDemoVisitors([
      at(0, "click", { word: "", label: "" }),
      at(1, "click", { word: "", label: "" }),
    ]);
    expect(visitors).toHaveLength(1);
    expect(visitors[0].word).toBe("");
    expect(visitors[0].labels).toEqual([]);
  });

  it("starts a visit at each entry, and after 30 minutes without events", () => {
    const [visitor] = groupDemoVisitors([
      at(0, "entry_new"),
      at(5, "click"),
      at(6, "entry_returning"),
      at(36, "click"),
      at(37, "click"),
    ]);
    expect(
      visitor.visits.map((visit) => [visit.entry, visit.events.length]),
    ).toEqual([
      ["new", 2],
      ["returning", 1],
      ["none", 2],
    ]);
    expect(visitor.visits[2].clickCount).toBe(2);
    expect(visitor.visits[0].startedAt).toBe(at(0, "click").occurredAt);
    expect(visitor.visits[0].endedAt).toBe(at(5, "click").occurredAt);
  });

  it("follows each run of the tour to its furthest step and its ending", () => {
    const [visitor] = groupDemoVisitors([
      at(0, "entry_new"),
      at(1, "tour_start"),
      step(2, 1),
      step(3, 2),
      step(4, 3),
      step(5, 2),
      at(6, "tour_skipped", { stepNumber: 2, stepCount: 12 }),
      at(7, "tour_restart"),
      step(8, 1),
      step(9, 12),
      at(10, "tour_finished"),
      at(11, "tour_restart"),
      step(12, 1),
    ]);
    const [visit] = visitor.visits;
    expect(
      visit.tours.map((tour) => ({
        started: tour.started.kind,
        furthest: tour.furthest?.stepNumber,
        ending: tour.ending.kind,
      })),
    ).toEqual([
      { started: "tour_start", furthest: 3, ending: "skipped" },
      { started: "tour_restart", furthest: 12, ending: "finished" },
      { started: "tour_restart", furthest: 1, ending: "none" },
    ]);
    const skipped = visit.tours[0].ending;
    expect(skipped.kind === "skipped" && skipped.at.stepNumber).toBe(2);
  });

  it("has no tour runs when the tour never started", () => {
    const [visitor] = groupDemoVisitors([at(0, "entry_new"), step(1, 1)]);
    expect(visitor.visits[0].tours).toEqual([]);
  });
});
