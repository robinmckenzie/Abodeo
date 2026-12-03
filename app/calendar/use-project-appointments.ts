// The appointments of one account project, for as long as the project is
// open (AD #70 Add Appointments To Projects). Mount it for one account and
// project, keyed on both: when it unmounts, an answer that arrives later is
// dropped. The appointments are Google Calendar events that Abodeo's own
// endpoints read and write; the browser never sees Google's token.
import { useCallback, useEffect, useRef, useState } from "react";

import { requestTimeout } from "../account/account-client";
import { accountHeader } from "../projects/projects-api";
import {
  calendarAppointmentsPath,
  calendarConnectionPath,
  type Appointment,
  type AppointmentFields,
  type AppointmentsResponse,
  type AppointmentWriteError,
  type ConnectionResponse,
  type CreateAppointmentRequest,
  type DeleteAppointmentRequest,
  type UpdateAppointmentRequest,
} from "./appointments-api";
import {
  calendarTestAppointmentPath,
  type CalendarResult,
} from "./calendar-api";

type Fetch = typeof fetch;

// How many times this page load has gone through Google by itself. At most
// one, so that a grant that does not fix the token cannot loop.
let automaticReconnects = 0;

export function resetAutomaticReconnects() {
  automaticReconnects = 0;
}

// Takes the page load's one automatic trip through Google, for another part
// of the page that needs a token, such as clearing the Bin (AD #72 Edit And
// Delete Appointments). False if it has been taken.
export function claimAutomaticReconnect() {
  if (automaticReconnects > 0) return false;
  automaticReconnects += 1;
  return true;
}

// Results after which Abodeo does not go through Google by itself.
export function isReconnectBlockedBy(result: CalendarResult | undefined) {
  return (
    result === "denied" || result === "wrong-account" || result === "failed"
  );
}

export type AppointmentsState =
  | { status: "loading" }
  | { status: "ready"; appointments: Appointment[] }
  // Google's token is missing or no good, and the person has to connect.
  // With why, when Abodeo tried to go through Google by itself and did not.
  | { status: "needs-grant"; reason?: StayReason }
  // On the way to Google.
  | { status: "connecting" }
  // Google cannot be reached or the answer was not usable.
  | { status: "unavailable" };

// Why the page did not leave for Google: the person chose to stay, or
// Google's address could not be got.
export type StayReason = "stayed" | "failed";

export type WriteResult =
  | { ok: true }
  | {
      ok: false;
      reason: AppointmentWriteError | "signed-out" | "unreachable";
    };

// Which appointment form is open: none, the new one, or one appointment's.
export type AppointmentForm = null | "new" | Appointment;

export type ProjectAppointmentsOptions = {
  accountId: string;
  projectId: string;
  // Asked once, as the section appears: whether to open the new appointment
  // form at once, because Google has just returned the browser with a good
  // token.
  shouldOpenForm?: () => boolean;
  // Whether opening the project may go through Google by itself. False
  // straight after the person refused or Google failed.
  canReconnectAutomatically?: boolean;
  // Gets the page ready to be left, false if the person chose to stay.
  onBeforeLeave: () => Promise<boolean>;
  // A failure that means the sign-in has changed, for the dashboard to check.
  onSignInChange?: (reason: "signed-out" | "account-changed") => void;
  fetchFn?: Fetch;
  // Where the page goes to reach Google.
  navigate?: (address: string) => void;
};

function readBrowserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

async function readJson(response: Response) {
  return (await response.json().catch(() => undefined)) as unknown;
}

// Longer than a read: the server may make several Google calls, and giving
// up first would invite a second, duplicate, appointment.
const writeAppointmentTimeout = 45_000;

export function useProjectAppointments({
  accountId,
  projectId,
  shouldOpenForm,
  canReconnectAutomatically = true,
  onBeforeLeave,
  onSignInChange,
  fetchFn = fetch,
  navigate = (address) => window.location.assign(address),
}: ProjectAppointmentsOptions) {
  const [state, setState] = useState<AppointmentsState>({ status: "loading" });
  const [form, setForm] = useState<AppointmentForm>(() =>
    shouldOpenForm?.() ? "new" : null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const isCurrentRef = useRef(true);
  const optionsRef = useRef({
    onBeforeLeave,
    onSignInChange,
    fetchFn,
    navigate,
    canReconnectAutomatically,
  });
  useEffect(() => {
    optionsRef.current = {
      onBeforeLeave,
      onSignInChange,
      fetchFn,
      navigate,
      canReconnectAutomatically,
    };
  });

  const send = useCallback(
    (path: string, init: RequestInit = {}, timeout = requestTimeout) => {
      // Called on its own: the browser's fetch fails if called as a method.
      const { fetchFn: sendRequest } = optionsRef.current;
      return sendRequest(path, {
        credentials: "same-origin",
        ...init,
        headers: { [accountHeader]: accountId, ...init.headers },
        signal: AbortSignal.timeout(timeout),
      });
    },
    [accountId],
  );

  // A refusal that means the page's sign-in is out of date.
  const noteSignInChange = useCallback((status: number) => {
    if (status === 401) optionsRef.current.onSignInChange?.("signed-out");
    if (status === 409) optionsRef.current.onSignInChange?.("account-changed");
  }, []);

  // Saves the page, then goes through Google and comes back to this project.
  // "left", or why it stayed. It does not leave once isCurrent says the
  // project has been closed or the effect run that asked has been cancelled.
  const connect = useCallback(
    async (
      openForm: boolean,
      isCurrent = () => isCurrentRef.current,
    ): Promise<"left" | StayReason> => {
      if (!(await optionsRef.current.onBeforeLeave())) return "stayed";
      try {
        const response = await send(calendarTestAppointmentPath, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            timeZone: readBrowserTimeZone(),
            projectId,
            openForm,
          }),
        });
        const body = response.ok ? await readJson(response) : undefined;
        const url = (body as { url?: unknown } | undefined)?.url;
        if (typeof url !== "string") {
          noteSignInChange(response.status);
          return "failed";
        }
        // Not if the person has moved to another project meanwhile.
        if (!isCurrent()) return "stayed";
        optionsRef.current.navigate(url);
        return "left";
      } catch {
        return "failed";
      }
    },
    [projectId, send, noteSignInChange],
  );

  useEffect(() => {
    isCurrentRef.current = true;
    // This run's own flag. In development StrictMode runs the effect twice,
    // and the second run sets isCurrentRef again, so the shared ref cannot
    // tell the first run it was cancelled. Without this, both runs would
    // decide about the one automatic reconnect, and the second would show
    // Connect while the first leaves for Google.
    let isCancelled = false;
    const isCurrent = () => !isCancelled;
    const run = async () => {
      let next: AppointmentsState = { status: "unavailable" };
      try {
        const response = await send(
          `${calendarAppointmentsPath}?projectId=${encodeURIComponent(projectId)}`,
        );
        if (isCancelled) return;
        const body = response.ok
          ? ((await readJson(response)) as AppointmentsResponse | undefined)
          : undefined;
        if (isCancelled) return;
        noteSignInChange(response.status);
        if (body?.status === "ok" && Array.isArray(body.appointments)) {
          next = { status: "ready", appointments: body.appointments };
        } else if (body?.status === "needs-grant") {
          const mayRedirect =
            body.connectedBefore === true &&
            optionsRef.current.canReconnectAutomatically &&
            automaticReconnects === 0;
          next = { status: "needs-grant" };
          if (mayRedirect) {
            automaticReconnects += 1;
            setState({ status: "connecting" });
            const result = await connect(false, isCurrent);
            if (result === "left" || isCancelled) return;
            next = { status: "needs-grant", reason: result };
          }
        }
      } catch {
        if (isCancelled) return;
      }
      setState(next);
    };
    void run();
    return () => {
      isCancelled = true;
      isCurrentRef.current = false;
    };
  }, [projectId, reloads, send, connect, noteSignInChange]);

  // Opens the form, new or for the appointment, if Google's token is good
  // enough to fill it in, and goes through Google first if not, so nothing
  // unsaved is lost at the redirect. Back from Google, the new form opens by
  // itself; to edit, the person clicks the appointment again.
  const openForm = async (appointment?: Appointment) => {
    setMessage(null);
    try {
      const response = await send(calendarConnectionPath);
      const body = response.ok
        ? ((await readJson(response)) as ConnectionResponse | undefined)
        : undefined;
      if (!isCurrentRef.current) return;
      noteSignInChange(response.status);
      if (body?.ready === true) {
        setForm(appointment ?? "new");
        return;
      }
      if (body === undefined) throw new Error("no answer");
    } catch {
      if (isCurrentRef.current) {
        setMessage(
          "The appointment form could not be opened. Please try again.",
        );
      }
      return;
    }
    const before = state;
    setState({ status: "connecting" });
    if (
      (await connect(appointment === undefined)) !== "left" &&
      isCurrentRef.current
    ) {
      setState(before);
    }
  };

  const closeForm = () => setForm(null);

  // Sends a change to Google through Abodeo, then closes the form and shows
  // the list as Google now has it. Nothing changes on the page until Google
  // has confirmed.
  const write = async (
    method: "POST" | "PUT" | "DELETE",
    body: object,
  ): Promise<WriteResult> => {
    try {
      const response = await send(
        calendarAppointmentsPath,
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
        writeAppointmentTimeout,
      );
      if (!isCurrentRef.current) return { ok: false, reason: "unreachable" };
      if (response.ok) {
        setForm(null);
        setReloads((count) => count + 1);
        return { ok: true };
      }
      noteSignInChange(response.status);
      if (response.status === 401 || response.status === 409) {
        const body = (await readJson(response)) as
          { error?: unknown } | undefined;
        if (body?.error === "token_expired") {
          return { ok: false, reason: "token_expired" };
        }
        return { ok: false, reason: "signed-out" };
      }
      return {
        ok: false,
        reason: response.status === 400 ? "invalid" : "unavailable",
      };
    } catch {
      return { ok: false, reason: "unreachable" };
    }
  };

  const withTimeZone = (fields: AppointmentFields) => ({
    ...fields,
    projectId,
    timeZone: readBrowserTimeZone() ?? null,
  });

  const add = (fields: AppointmentFields) =>
    write("POST", withTimeZone(fields) satisfies CreateAppointmentRequest);

  const edit = (eventId: string, fields: AppointmentFields) =>
    write("PUT", {
      ...withTimeZone(fields),
      eventId,
    } satisfies UpdateAppointmentRequest);

  const remove = (eventId: string) =>
    write("DELETE", { projectId, eventId } satisfies DeleteAppointmentRequest);

  // The Connect button (without the form), and Reconnect after the token
  // ended with the form open (with it, empty: what was typed is not kept).
  const reconnect = async (withForm: boolean) => {
    setMessage(null);
    const before = state;
    setState({ status: "connecting" });
    if ((await connect(withForm)) !== "left" && isCurrentRef.current) {
      setState(before);
    }
  };

  return {
    state,
    form,
    message,
    openForm,
    closeForm,
    add,
    edit,
    remove,
    reconnect,
  };
}
