// The demo activity page (AD #141 Demo Activity Page): what each demo visitor
// did, from the events AD #140 Demo Visit Tracking records, for Robin's own
// account only. Each visitor is one random word, with the labels it used;
// its visits show the tour's furthest step and ending, and every event.
// Read-only, and plain. Times are in the browser's own time zone.
import { useEffect, useState } from "react";

import type { Route } from "./+types/demo-activity";
import {
  loadDemoActivity,
  type DemoActivityResult,
} from "../account/account-client";
import {
  describeDemoEvent,
  describeDemoStep,
  groupDemoVisitors,
  type DemoTourRun,
  type DemoVisit,
  type DemoVisitor,
} from "../account/demo-activity";
import { useScreenAccount } from "../screen-context";
import { ScreenPanel } from "../screen-panel";
import { ActivityIcon } from "../ui/icons";

export const meta: Route.MetaFunction = () => [
  { title: "Demo activity - Abodeo" },
  { name: "description", content: "What demo visitors did." },
];

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

// Such as "Sun 29 Nov 2026, 14:05:31", in the browser's time zone.
function formatEventTime(iso: string) {
  return timeFormat.format(new Date(iso));
}

// Such as "12 min" or "under a minute".
function formatVisitLength(visit: DemoVisit) {
  const minutes = Math.round(
    (Date.parse(visit.endedAt) - Date.parse(visit.startedAt)) / 60_000,
  );
  return minutes < 1 ? "under a minute" : `${minutes} min`;
}

const entryText: Record<DemoVisit["entry"], string> = {
  new: "New visitor",
  returning: "Returning visitor",
  none: "No entry through /demo",
};

// Such as "Furthest step 7 of 12 (Due date), skipped at step 5 of 12".
function describeTourRun(tour: DemoTourRun) {
  const how = tour.started.kind === "tour_restart" ? "Restarted" : "Started";
  const furthest = tour.furthest
    ? `furthest ${describeDemoStep(tour.furthest)}`
    : "no step shown";
  const ending =
    tour.ending.kind === "finished"
      ? "finished"
      : tour.ending.kind === "skipped"
        ? `skipped at ${describeDemoStep(tour.ending.at)}`
        : "no ending";
  return `${how} ${formatEventTime(tour.started.occurredAt)}: ${furthest}, ${ending}`;
}

function describeVisitor(visitor: DemoVisitor) {
  const word = visitor.word || "No word";
  return visitor.labels.length > 0
    ? `${word} - ${visitor.labels.join(", then ")}`
    : word;
}

function VisitDetails({ visit }: { visit: DemoVisit }) {
  const clicks = visit.clickCount === 1 ? "1 click" : `${visit.clickCount} clicks`;
  return (
    <section className="demo-activity-visit">
      <h4>
        {formatEventTime(visit.startedAt)} - {formatVisitLength(visit)}
      </h4>
      <p className="demo-activity-summary">
        {entryText[visit.entry]}
        {" · "}
        Label: {visit.labels.join(", ") || "none"}
        {" · "}
        {clicks}
      </p>
      {visit.tours.length === 0 ? (
        <p className="demo-activity-summary">Tour not started.</p>
      ) : (
        <ul className="demo-activity-tours">
          {visit.tours.map((tour) => (
            <li key={tour.started.id}>{describeTourRun(tour)}</li>
          ))}
        </ul>
      )}
      <table className="demo-activity-events">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">What happened</th>
            <th scope="col">Page</th>
          </tr>
        </thead>
        <tbody>
          {visit.events.map((event) => (
            <tr key={event.id} data-kind={event.kind}>
              <td className="demo-activity-time">
                {formatEventTime(event.occurredAt)}
              </td>
              <td>{describeDemoEvent(event)}</td>
              <td className="demo-activity-path">{event.page}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function DemoActivity() {
  // Read-only, so nothing needs saving before leaving.
  const account = useScreenAccount();
  const accountId = account.view.kind === "signed-in" ? account.view.id : null;
  const [loaded, setLoaded] = useState<{
    accountId: string;
    result: DemoActivityResult;
  } | null>(null);
  useEffect(() => {
    if (!accountId) return;
    let isCurrent = true;
    void loadDemoActivity().then((result) => {
      if (isCurrent) setLoaded({ accountId, result });
    });
    return () => {
      isCurrent = false;
    };
  }, [accountId]);
  const result =
    accountId && loaded?.accountId === accountId ? loaded.result : null;
  const isSignedOut =
    account.view.kind === "signed-out" ||
    account.view.kind === "not-configured";

  return (
    <ScreenPanel
      title="Demo activity"
      icon={<ActivityIcon />}
      className="demo-activity-page"
    >
      {(account.view.kind === "checking" || (accountId && !result)) && (
        <p role="status">Loading…</p>
      )}
      {(isSignedOut || result?.kind === "not-allowed") && (
        <p className="people-hint">Only Robin can see this page.</p>
      )}
      {(account.view.kind === "unavailable" ||
        result?.kind === "unavailable") && (
        <p className="dashboard-notice" role="alert">
          Abodeo could not load the demo activity. Please try again later.
        </p>
      )}
      {result?.kind === "ready" &&
        (result.events.length === 0 ? (
          <p className="dashboard-empty">No demo visits yet.</p>
        ) : (
          groupDemoVisitors(result.events).map((visitor) => (
            <article
              key={visitor.word || "no-word"}
              className="demo-activity-visitor"
            >
              <h3>{describeVisitor(visitor)}</h3>
              {visitor.visits.map((visit) => (
                <VisitDetails key={visit.events[0].id} visit={visit} />
              ))}
            </article>
          ))
        ))}
    </ScreenPanel>
  );
}
