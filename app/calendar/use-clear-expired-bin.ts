// Clears the account's projects binned for longer than the cooling-off
// period, with their appointments, once each time the dashboard loads them
// (AD #72 Edit And Delete Appointments). If Google's token has ended for an
// account that has connected before, it goes through Google by itself, once
// per page load and not straight after a refusal or failure, and Google
// returns the browser to the dashboard, which tries again. Otherwise the
// dashboard shows a notice: Connect, or that a project stays in the Bin.
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import type { Fetch } from "../projects/account-projects";
import {
  expiredBinReturnParameter,
  expiredBinReturnTarget,
  expiredBinReturnValue,
} from "./binned-projects-api";
import { clearExpiredBin, startBinGrant } from "./binned-projects-client";
import {
  readCalendarResult,
  removeCalendarResult,
  type CalendarResult,
} from "./calendar-api";
import {
  claimAutomaticReconnect,
  isReconnectBlockedBy,
} from "./use-project-appointments";

// "connect": Google is needed and Abodeo did not go through it by itself.
// "failed": a project's appointments could not be deleted, so it stays.
export type ClearBinNotice = "connect" | "failed" | null;

// What Google said when it returned the browser here to clear the Bin, or
// undefined if it did not.
function readClearReturn(search: string): CalendarResult | undefined {
  const parameters = new URLSearchParams(search);
  return parameters.get(expiredBinReturnParameter) === expiredBinReturnValue
    ? readCalendarResult(search)
    : undefined;
}

// The address without the return to clear the Bin.
function removeClearReturn(search: string) {
  const parameters = new URLSearchParams(removeCalendarResult(search));
  parameters.delete(expiredBinReturnParameter);
  const query = parameters.toString();
  return query ? `?${query}` : "";
}

export function useClearExpiredBin({
  accountId,
  isReady,
  onCleared,
  onBeforeLeave,
  fetchFn = fetch,
  leave = (address) => window.location.assign(address),
}: {
  // Null while no account's projects are shown.
  accountId: string | null;
  // Whether the account's projects have loaded.
  isReady: boolean;
  // Some were cleared, so the Bin's count has changed.
  onCleared: () => void;
  // Gets the page ready to be left, false if the person chose to stay.
  onBeforeLeave: () => Promise<boolean>;
  fetchFn?: Fetch;
  leave?: (address: string) => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<ClearBinNotice>(null);
  const [returnResult] = useState(() => readClearReturn(location.search));
  const optionsRef = useRef({ onCleared, onBeforeLeave, fetchFn, leave });
  useEffect(() => {
    optionsRef.current = { onCleared, onBeforeLeave, fetchFn, leave };
  });

  // The address is cleaned once read.
  useEffect(() => {
    const parameters = new URLSearchParams(location.search);
    if (!parameters.has(expiredBinReturnParameter)) return;
    navigate(
      { pathname: location.pathname, search: removeClearReturn(location.search) },
      { replace: true, state: location.state },
    );
  }, [location, navigate]);

  // Saves the page, then goes through Google and back here. False if it
  // stayed.
  const goThroughGoogle = async (forAccount: string) => {
    const options = optionsRef.current;
    if (!(await options.onBeforeLeave())) return false;
    const grant = await startBinGrant(
      forAccount,
      expiredBinReturnTarget,
      options.fetchFn,
    );
    if (!grant.ok) return false;
    options.leave(grant.url);
    return true;
  };

  // Once per account each time the dashboard loads its projects, though
  // development runs the effect twice.
  const clearedForRef = useRef<string | null>(null);
  const accountIdRef = useRef(accountId);
  useEffect(() => {
    accountIdRef.current = accountId;
  });
  useEffect(() => {
    if (!accountId || !isReady || clearedForRef.current === accountId) return;
    clearedForRef.current = accountId;
    void (async () => {
      const result = await clearExpiredBin(
        accountId,
        optionsRef.current.fetchFn,
      );
      if (accountIdRef.current !== accountId) return;
      if (result.status === "done") {
        if (result.cleared > 0) optionsRef.current.onCleared();
      } else if (result.status === "needs-grant") {
        const mayGo =
          !isReconnectBlockedBy(returnResult) && claimAutomaticReconnect();
        if (!mayGo || !(await goThroughGoogle(accountId))) {
          setNotice("connect");
        }
      } else if (result.status === "unavailable") {
        setNotice("failed");
      }
    })();
  }, [accountId, isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => {
    if (!accountId) return;
    setNotice(null);
    if (!(await goThroughGoogle(accountId))) setNotice("connect");
  };

  return { notice, connect, dismiss: () => setNotice(null) };
}
