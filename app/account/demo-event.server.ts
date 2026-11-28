// What a demo visitor did (AD #140 Demo Visit Tracking), in the demo_event
// table of db/demo-events.sql: entering /demo, the tour's start, each step
// reached and how it ended, and every click. Each except a click is also
// emailed to Robin, with no cooldown or hourly limit, unless the label is one
// of Robin's own.
import { demoEventKinds, type DemoEventKind } from "./account-api";
import type { HistoryDatabase } from "./account-history.server";
import {
  accountStoreTimeout,
  readErrorCode,
  respondWithError,
  withTimeout,
} from "./account-profile.server";
import { readVisitPlace } from "./site-visit.server";
import { readLabel } from "./usage-label.server";
import { readVisitorWord } from "./visitor-word.server";
import { sendEmail, type VisitAlertSettings } from "./visit-alert.server";

export type DemoEvent = {
  label: string;
  word: string;
  kind: DemoEventKind;
  stepNumber: number | null;
  stepCount: number | null;
  stepName: string;
  page: string;
  target: string;
};

export type DemoEventStore = {
  record(event: DemoEvent): Promise<void>;
};

export function createDemoEventStore(
  database: Pick<HistoryDatabase, "query">,
): DemoEventStore {
  return {
    async record(event) {
      await database.query(
        `insert into demo_event
           (label, visitor_word, kind, step_number, step_count, step_name, page, target)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          event.label,
          event.word,
          event.kind,
          event.stepNumber,
          event.stepCount,
          event.stepName,
          event.page,
          event.target,
        ],
      );
    },
  };
}

const maxBodyLength = 2000;
const maxStepNameLength = 50;
const maxPageLength = 200;
const maxTargetLength = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, maxLength: number) {
  if (value === undefined) return "";
  if (typeof value !== "string") return undefined;
  return [...value.trim()].slice(0, maxLength).join("");
}

function readStepNumber(value: unknown) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 100
    ? value
    : undefined;
}

// What the browser may report: never an entry, which comes from the site
// visit. A step and a skip must say which step, of how many.
const reportedKinds = new Set<string>(
  demoEventKinds.filter((kind) => !kind.startsWith("entry_")),
);

// The event in a report's body, under the request's own label and word, or
// undefined if the body is not a valid report.
export function readDemoEvent(
  text: string,
  headers: Headers,
): DemoEvent | undefined {
  if (text.length > maxBodyLength) return undefined;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(body) || typeof body.kind !== "string") return undefined;
  if (!reportedKinds.has(body.kind)) return undefined;
  const kind = body.kind as DemoEventKind;
  const stepName = readText(body.stepName, maxStepNameLength);
  const page = readText(body.page, maxPageLength);
  const target = readText(body.target, maxTargetLength);
  if (stepName === undefined || page === undefined || target === undefined) {
    return undefined;
  }
  const hasStep = kind === "step" || kind === "tour_skipped";
  let stepNumber: number | null = null;
  let stepCount: number | null = null;
  if (hasStep) {
    const number = readStepNumber(body.stepNumber);
    const count = readStepNumber(body.stepCount);
    if (number === undefined || count === undefined || number > count) {
      return undefined;
    }
    stepNumber = number;
    stepCount = count;
  }
  return {
    label: readLabel(headers),
    word: readVisitorWord(headers),
    kind,
    stepNumber,
    stepCount,
    stepName: hasStep ? stepName : "",
    page,
    target: kind === "click" ? target : "",
  };
}

function describeStep(event: DemoEvent) {
  const name = event.stepName ? ` (${event.stepName})` : "";
  return `step ${event.stepNumber} of ${event.stepCount}${name}`;
}

// The subject's ending, such as "step 3 of 12 (Due date)", and the sentence
// that opens the email.
function describeEvent(event: DemoEvent) {
  switch (event.kind) {
    case "entry_new":
      return { what: "opened the demo", sentence: "A new visitor opened the demo." };
    case "entry_returning":
      return {
        what: "came back to the demo",
        sentence: "A returning visitor opened the demo again.",
      };
    case "tour_start":
      return { what: "started the tour", sentence: "The visitor started the tour." };
    case "tour_restart":
      return {
        what: "restarted the tour",
        sentence: "The visitor restarted the tour from the menu.",
      };
    case "step":
      return {
        what: describeStep(event),
        sentence: `The visitor reached ${describeStep(event)} of the tour.`,
      };
    case "tour_finished":
      return {
        what: "finished the tour",
        sentence: "The visitor finished the tour, pressing Done on its last step.",
      };
    case "tour_skipped":
      return {
        what: `skipped the tour at ${describeStep(event)}`,
        sentence: `The visitor skipped the tour at ${describeStep(event)}.`,
      };
    case "click":
      return {
        what: `clicked ${event.target}`,
        sentence: `The visitor clicked ${event.target}.`,
      };
  }
}

export type DemoPlace = { country: string; city: string };

// The email about an event, readable on its own.
export function formatDemoAlert(
  event: DemoEvent,
  place: DemoPlace,
  occurredAt: Date,
) {
  const { what, sentence } = describeEvent(event);
  const where = [place.city, place.country].filter(Boolean).join(", ");
  return {
    subject: `Abodeo demo - ${event.label || "Unknown visitor"} - ${what}`,
    text: [
      sentence,
      `Label: ${event.label || "none"}`,
      `Visitor word: ${event.word || "none"}`,
      `Page: ${event.page || "unknown"}`,
      `Place: ${where || "unknown"}`,
      `Time (UTC): ${occurredAt.toISOString()}`,
    ].join("\n"),
  };
}

// Whether an event is emailed: not a click, and not under one of Robin's
// own labels.
export function isDemoAlertDue(event: DemoEvent, ignoredLabels: string[]) {
  return (
    event.kind !== "click" &&
    !ignoredLabels.includes(event.label.toLowerCase())
  );
}

function reportDemoEventFailure(code: string | undefined) {
  console.error(JSON.stringify({ type: "demo_event_failed", code }));
}

export type DemoEventDependencies = {
  store: DemoEventStore;
  alerts: VisitAlertSettings | undefined;
  sendAlert?: typeof sendEmail;
  timeout?: number;
  reportFailure?: (code: string | undefined) => void;
};

// Records an event and emails it if it is due. A failed email loses the
// email, not the record. Used by the demo's own reports and by the site
// visit for the entry.
export async function recordDemoEvent(
  event: DemoEvent,
  headers: Headers,
  {
    store,
    alerts,
    sendAlert = sendEmail,
    timeout = accountStoreTimeout,
    reportFailure = reportDemoEventFailure,
  }: DemoEventDependencies,
) {
  await withTimeout(store.record(event), timeout);
  if (alerts && isDemoAlertDue(event, alerts.ignoredLabels)) {
    await sendAlert(
      alerts,
      formatDemoAlert(event, readVisitPlace(headers), new Date()),
    ).catch((error: unknown) => reportFailure(readErrorCode(error)));
  }
}

// Handles POST of demoEventPath. No sign-in is needed, as for the site visit.
export async function handleDemoEventRequest(
  request: Request,
  dependencies: DemoEventDependencies,
): Promise<Response> {
  if (request.method !== "POST") {
    return respondWithError(405, "method_not_allowed");
  }
  // A form on another site cannot send JSON, so it cannot add an event.
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
    return respondWithError(400, "invalid_request");
  }
  const event = readDemoEvent(
    await request.text().catch(() => ""),
    request.headers,
  );
  if (!event) return respondWithError(400, "invalid_request");
  try {
    await recordDemoEvent(event, request.headers, dependencies);
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    (dependencies.reportFailure ?? reportDemoEventFailure)(
      readErrorCode(error),
    );
    return respondWithError(503, "unavailable");
  }
}
