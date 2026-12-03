// The Bin (AD #62 Delete Projects): the account's deleted projects, which can
// be restored until the dashboard next clears those past the cooling-off
// period, or deleted for good at once. Loading this page never clears
// anything, so a project past the period stays here, and can be restored,
// until the dashboard does. Deleting for good deletes the project's
// appointments from Google Calendar too, so it may go through Google first
// and come back here (AD #72 Edit And Delete Appointments).
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import type { Route } from "./+types/bin";
import { binReturnTarget } from "../calendar/binned-projects-api";
import {
  deleteBinnedProject,
  readBinnedAppointmentCount,
  startBinGrant,
} from "../calendar/binned-projects-client";
import {
  readCalendarResult,
  removeCalendarResult,
  type CalendarResult,
} from "../calendar/calendar-api";
import {
  loadAccountBin,
  restoreAccountProject,
  type AccountFailure,
  type BinnedProject,
} from "../projects/account-projects";
import {
  describeBinTimeLeft,
  isPastBinPeriod,
} from "../projects/delete-project";
import { useRefreshBinCount, useScreenAccount } from "../screen-context";
import { ScreenPanel } from "../screen-panel";
import { DeleteProjectDialog } from "../projects/delete-project-dialog";
import {
  FloatingMessages,
  useFloatingMessages,
} from "../ui/floating-messages";
import { BinIcon, BinScreenIcon } from "../ui/icons";

export const meta: Route.MetaFunction = () => [
  { title: "Bin - Abodeo" },
  { name: "description", content: "Deleted projects." },
];

type BinState =
  | { status: "loading" }
  | { status: "unavailable" }
  | {
      status: "ready";
      projects: BinnedProject[];
      unreadableCount: number;
      imageCounts: Record<string, number>;
    };

// How often the time left is worked out again while the page is open.
const clockInterval = 60 * 1000;

const failureMessage =
  "Not deleted: Abodeo could not delete this project and its appointments, so it stays in the Bin.";
const tokenEndedMessage =
  "Not deleted: your Google connection has ended. Cancel and try again.";
const countFailureMessage =
  "Google Calendar cannot be reached, so this project cannot be deleted permanently right now. Please try again.";

// What to say when Google returned the browser here without a connection.
function describeReturnResult(result: CalendarResult | undefined) {
  switch (result) {
    case "denied":
      return "Calendar access was not given, so the project's appointments cannot be deleted. It stays in the Bin.";
    case "wrong-account":
      return "Choose the Google account you signed in with to delete the project's appointments.";
    case "failed":
      return "Google Calendar could not be connected. Please try again.";
    default:
      return null;
  }
}

export default function Bin() {
  // Nothing on this screen is left unsaved, so it registers nothing to do
  // before leaving.
  const account = useScreenAccount();
  const refreshBinCount = useRefreshBinCount();
  const accountId = account.view.kind === "signed-in" ? account.view.id : null;
  const [loaded, setLoaded] = useState<{
    accountId: string;
    state: BinState;
  } | null>(null);
  const state: BinState =
    accountId && loaded?.accountId === accountId
      ? loaded.state
      : { status: "loading" };
  const [now, setNow] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{
    project: BinnedProject;
    appointmentCount: number;
    isBusy: boolean;
    message: string | null;
  } | null>(null);
  const { boxes: messageBoxes, showMessage } = useFloatingMessages();

  // Back from Google: says why it did not connect, if it did not, and takes
  // the result from the address. The person then clicks again.
  const location = useLocation();
  const navigate = useNavigate();
  const [returnResult] = useState(() => readCalendarResult(location.search));
  // Once, though development runs the effect twice.
  const isReturnNotedRef = useRef(false);
  useEffect(() => {
    if (returnResult === undefined || isReturnNotedRef.current) return;
    isReturnNotedRef.current = true;
    const note = describeReturnResult(returnResult);
    if (note) showMessage(note, true);
    navigate(
      {
        pathname: location.pathname,
        search: removeCalendarResult(location.search),
      },
      { replace: true, state: location.state },
    );
  }, [returnResult]); // eslint-disable-line react-hooks/exhaustive-deps
  const recheckRef = useRef(account.recheck);
  useEffect(() => {
    recheckRef.current = account.recheck;
  });

  // Only the Bin's own list is read, never the dashboard's, which would clear
  // the projects past the cooling-off period. Changing reloadCount reads it
  // again.
  const [reloadCount, setReloadCount] = useState(0);
  const reload = () => {
    setReloadCount((count) => count + 1);
    refreshBinCount();
  };
  useEffect(() => {
    if (!accountId) return;
    let isCurrent = true;
    void loadAccountBin(accountId).then((result) => {
      if (!isCurrent) return;
      setNow(Date.now());
      if (!result.ok) {
        noteFailure(result.reason, recheckRef.current);
        setLoaded({ accountId, state: { status: "unavailable" } });
        return;
      }
      setLoaded({
        accountId,
        state: {
          status: "ready",
          projects: result.projects,
          unreadableCount: result.unreadableCount,
          imageCounts: result.imageCounts,
        },
      });
    });
    return () => {
      isCurrent = false;
    };
  }, [accountId, reloadCount]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), clockInterval);
    return () => clearInterval(timer);
  }, []);

  const restore = async ({ project }: BinnedProject) => {
    if (!accountId || busyId) return;
    setBusyId(project.id);
    const result = await restoreAccountProject(accountId, project.id);
    setBusyId(null);
    if (result.ok) {
      showMessage(`“${project.title}” was restored.`);
    } else {
      noteFailure(result.reason, account.recheck);
      showMessage(
        result.reason === "not-found"
          ? `“${project.title}” is no longer in the Bin.`
          : "Not restored: Abodeo could not restore this project.",
        true,
      );
    }
    reload();
  };

  // Asks how many appointments the project has before confirming, and goes
  // through Google first if its token is missing or about to end.
  const startDeletePermanently = async (binned: BinnedProject) => {
    if (!accountId || busyId) return;
    setBusyId(binned.project.id);
    const counted = await readBinnedAppointmentCount(
      accountId,
      binned.project.id,
    );
    if (counted.ok) {
      setBusyId(null);
      setDeleting({
        project: binned,
        appointmentCount: counted.count,
        isBusy: false,
        message: null,
      });
      return;
    }
    if (counted.reason === "needs-grant") {
      const grant = await startBinGrant(accountId, binReturnTarget);
      if (grant.ok) {
        // Stays busy until the browser has left.
        window.location.assign(grant.url);
        return;
      }
      noteFailure(grant.reason, account.recheck);
    } else {
      noteFailure(counted.reason, account.recheck);
    }
    setBusyId(null);
    showMessage(
      counted.reason === "not-found"
        ? `“${binned.project.title}” is no longer in the Bin.`
        : countFailureMessage,
      true,
    );
    if (counted.reason === "not-found") reload();
  };

  const confirmDeletePermanently = async () => {
    if (!accountId || !deleting || deleting.isBusy) return;
    const { project } = deleting.project;
    setDeleting({ ...deleting, isBusy: true, message: null });
    const result = await deleteBinnedProject(accountId, project.id);
    if (!result.ok) {
      if (result.reason !== "token-expired") {
        noteFailure(result.reason, account.recheck);
      }
      const message =
        result.reason === "token-expired" ? tokenEndedMessage : failureMessage;
      setDeleting((current) =>
        current ? { ...current, isBusy: false, message } : null,
      );
      return;
    }
    setDeleting(null);
    showMessage(`“${project.title}” was deleted permanently.`);
    reload();
  };

  return (
    <>
      <ScreenPanel
        title="Bin"
        icon={
          <BinScreenIcon
            count={state.status === "ready" ? state.projects.length : 0}
          />
        }
        className="bin-page"
      >
        {account.view.kind === "checking" && <p role="status">Loading…</p>}
        {(account.view.kind === "signed-out" ||
          account.view.kind === "not-configured") && (
          <p className="people-hint">
            Sign in to use the Bin. Projects deleted while signed out are
            removed for good.
          </p>
        )}
        {account.view.kind === "unavailable" && (
          <p className="dashboard-notice" role="alert">
            Your Bin cannot be loaded right now. Please try again later.
          </p>
        )}
        {accountId && state.status === "loading" && (
          <p role="status">Loading…</p>
        )}
        {accountId && state.status === "unavailable" && (
          <p className="dashboard-notice" role="alert">
            Your Bin cannot be loaded right now. Please try again later.
          </p>
        )}
        {state.status === "ready" && (
          <>
            {state.unreadableCount > 0 && (
              <p className="dashboard-notice" role="alert">
                {state.unreadableCount === 1
                  ? "1 deleted project cannot be read, so it is not shown. It has been left as it is."
                  : `${state.unreadableCount} deleted projects cannot be read, so they are not shown. They have been left as they are.`}
              </p>
            )}
            {state.projects.length === 0 ? (
              <p className="dashboard-empty">The Bin is empty.</p>
            ) : (
              <ul className="bin-list" aria-label="Deleted projects">
                {state.projects.map((binned) => {
                  const { project, deletedAt } = binned;
                  const isPast = isPastBinPeriod(deletedAt, now);
                  return (
                    <li key={project.id} className="bin-row">
                      <div className="bin-details">
                        <span className="bin-title">{project.title}</span>
                        <span
                          className={isPast ? "bin-time is-past" : "bin-time"}
                        >
                          {describeBinTimeLeft(deletedAt, now)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="button-secondary"
                        disabled={busyId !== null}
                        onClick={() => void restore(binned)}
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className="button-delete bin-delete"
                        disabled={busyId !== null}
                        onClick={() => void startDeletePermanently(binned)}
                      >
                        <BinIcon />
                        Delete permanently
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </ScreenPanel>
      {deleting && state.status === "ready" && (
        <DeleteProjectDialog
          project={deleting.project.project}
          imageCount={state.imageCounts[deleting.project.project.id] ?? 0}
          appointmentCount={deleting.appointmentCount}
          mode="permanent"
          isBusy={deleting.isBusy}
          message={deleting.message}
          onConfirm={() => void confirmDeletePermanently()}
          onCancel={() => setDeleting(null)}
        />
      )}
      <FloatingMessages boxes={messageBoxes} />
    </>
  );
}

// A failure that means the sign-in has changed checks it again.
function noteFailure(reason: AccountFailure, recheck: () => void) {
  if (reason === "signed-out" || reason === "account-changed") recheck();
}
