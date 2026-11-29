// The demo activity page (AD #141 Demo Activity Page): what each demo visitor
// did, read from the demo_event table of AD #140 Demo Visit Tracking, grouped
// by the visitor's random word into visits and tour runs. Shared by the server
// and the page, so it uses neither Node nor browser APIs.
import type { DemoEventKind } from "./account-api";

// One demo event as the page receives it, with the server's time.
export type DemoActivityEvent = {
  id: number;
  // An ISO time.
  occurredAt: string;
  label: string;
  word: string;
  kind: DemoEventKind;
  stepNumber: number | null;
  stepCount: number | null;
  stepName: string;
  page: string;
  target: string;
};

type DescribedEvent = Pick<
  DemoActivityEvent,
  "kind" | "stepNumber" | "stepCount" | "stepName" | "target"
>;

// Such as "step 3 of 12 (Due date)".
export function describeDemoStep(event: DescribedEvent) {
  const name = event.stepName ? ` (${event.stepName})` : "";
  return `step ${event.stepNumber} of ${event.stepCount}${name}`;
}

// What happened, as the emails' subjects and the page say it, such as
// "started the tour" or "clicked button \"Next\"".
export function describeDemoEvent(event: DescribedEvent) {
  switch (event.kind) {
    case "entry_new":
      return "opened the demo";
    case "entry_returning":
      return "came back to the demo";
    case "tour_start":
      return "started the tour";
    case "tour_restart":
      return "restarted the tour";
    case "step":
      return describeDemoStep(event);
    case "tour_finished":
      return "finished the tour";
    case "tour_skipped":
      return `skipped the tour at ${describeDemoStep(event)}`;
    case "click":
      return `clicked ${event.target}`;
  }
}

// A visit begins at an entry, or at the first event after this long without
// any, so that coming back later without /demo is a visit of its own
// (provisional).
export const demoVisitGapMinutes = 30;

export type DemoTourEnding =
  | { kind: "finished" }
  | { kind: "skipped"; at: DemoActivityEvent }
  | { kind: "none" };

// One run of the tour, from its start or a restart to its end or the next
// run.
export type DemoTourRun = {
  started: DemoActivityEvent;
  // The step with the highest number reached, or null if none was shown.
  furthest: DemoActivityEvent | null;
  ending: DemoTourEnding;
};

export type DemoVisit = {
  // How the visit began: through /demo as a new or returning visitor, or
  // without an entry.
  entry: "new" | "returning" | "none";
  startedAt: string;
  endedAt: string;
  // The labels used in the visit, in the order first seen.
  labels: string[];
  clickCount: number;
  tours: DemoTourRun[];
  events: DemoActivityEvent[];
};

export type DemoVisitor = {
  // The random word, or "" for events with none.
  word: string;
  // The labels used, in the order first seen.
  labels: string[];
  lastActiveAt: string;
  // Oldest first.
  visits: DemoVisit[];
};

function addLabel(labels: string[], label: string) {
  if (label !== "" && !labels.includes(label)) labels.push(label);
}

function isEntry(event: DemoActivityEvent) {
  return event.kind === "entry_new" || event.kind === "entry_returning";
}

function startsTour(event: DemoActivityEvent) {
  return event.kind === "tour_start" || event.kind === "tour_restart";
}

function buildVisit(events: DemoActivityEvent[]): DemoVisit {
  const labels: string[] = [];
  const tours: DemoTourRun[] = [];
  let tour: DemoTourRun | null = null;
  for (const event of events) {
    addLabel(labels, event.label);
    if (startsTour(event)) {
      tour = { started: event, furthest: null, ending: { kind: "none" } };
      tours.push(tour);
      continue;
    }
    if (!tour || tour.ending.kind !== "none") continue;
    if (event.kind === "step") {
      if (
        !tour.furthest ||
        (event.stepNumber ?? 0) > (tour.furthest.stepNumber ?? 0)
      ) {
        tour.furthest = event;
      }
    } else if (event.kind === "tour_finished") {
      tour.ending = { kind: "finished" };
    } else if (event.kind === "tour_skipped") {
      tour.ending = { kind: "skipped", at: event };
    }
  }
  const first = events[0];
  return {
    entry:
      first.kind === "entry_new"
        ? "new"
        : first.kind === "entry_returning"
          ? "returning"
          : "none",
    startedAt: first.occurredAt,
    endedAt: events[events.length - 1].occurredAt,
    labels,
    clickCount: events.filter((event) => event.kind === "click").length,
    tours,
    events,
  };
}

// Splits one visitor's events, oldest first, into visits.
function splitVisits(events: DemoActivityEvent[]) {
  const gap = demoVisitGapMinutes * 60 * 1000;
  const visits: DemoActivityEvent[][] = [];
  let previous: DemoActivityEvent | undefined;
  for (const event of events) {
    const isNewVisit =
      !previous ||
      isEntry(event) ||
      Date.parse(event.occurredAt) - Date.parse(previous.occurredAt) >= gap;
    if (isNewVisit) visits.push([event]);
    else visits[visits.length - 1].push(event);
    previous = event;
  }
  return visits.map(buildVisit);
}

// The visitors, the most recently active first, from the events in time
// order.
export function groupDemoVisitors(events: DemoActivityEvent[]): DemoVisitor[] {
  const byWord = new Map<string, DemoActivityEvent[]>();
  for (const event of events) {
    const list = byWord.get(event.word);
    if (list) list.push(event);
    else byWord.set(event.word, [event]);
  }
  const visitors = [...byWord].map(([word, wordEvents]): DemoVisitor => {
    const labels: string[] = [];
    for (const event of wordEvents) addLabel(labels, event.label);
    return {
      word,
      labels,
      lastActiveAt: wordEvents[wordEvents.length - 1].occurredAt,
      visits: splitVisits(wordEvents),
    };
  });
  return visitors.sort(
    (a, b) => Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt),
  );
}

// What demoActivityPath gives Robin: every event, oldest first.
export type DemoActivityResponse = { events: DemoActivityEvent[] };
