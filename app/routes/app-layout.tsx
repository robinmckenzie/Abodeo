// The frame every screen after the home page shares (AD #99 Layout and Style
// Tidy): the left-hand column with the logo, the account area and the menu,
// and the signed-in account, looked up once. The screen itself is the outlet,
// and tells the layout how it is left through useScreenLeave.
import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";

import { demoAccountEmail } from "../account/account-api";
import { loadDemoActivityAccess } from "../account/account-client";
import { useAccount } from "../account/use-account";
import { useDemoClicks } from "../account/use-demo-clicks";
import { loadAccountBin } from "../projects/account-projects";
import { AppMenu, useScreenLinkClick, type MenuScreen } from "../app-menu";
import { Logo, logoName } from "../logo";
import { DiscoveryHud } from "../discovery/discovery-hud";
import type { ScreenContext, ScreenLeave } from "../screen-context";
import { useKeepScrollOnResize } from "./use-keep-scroll-on-resize";

// Whether each screen's title stays in view while its content scrolls. One
// switch, so that it can be tried and taken away: the style is under the
// data-sticky-titles attribute.
const isScreenTitleSticky = true;

export default function AppLayout() {
  useKeepScrollOnResize();
  const pathname = useLocation().pathname;
  const current = pathname as MenuScreen;
  const leaveRef = useRef<ScreenLeave>({});
  const account = useAccount({
    onBeforeLeave: async () => (await leaveRef.current.onBeforeLeave?.()) ?? true,
    onLeaving: (action) => leaveRef.current.onLeaving?.(action),
    onLeaveFailed: () => leaveRef.current.onLeaveFailed?.(),
  });
  // Every click on the demo is recorded (AD #140 Demo Visit Tracking).
  useDemoClicks(
    account.view.kind === "signed-in" &&
      account.view.email === demoAccountEmail,
  );
  const getClickHandler = useScreenLinkClick(
    async () => (await leaveRef.current.onBeforeLeave?.()) ?? true,
  );

  // How many projects are in the Bin, for the menu. Unknown until read, and
  // when it cannot be read.
  const accountId = account.view.kind === "signed-in" ? account.view.id : null;
  const [binCount, setBinCount] = useState<{
    accountId: string;
    count: number;
  } | null>(null);
  const [binReloadCount, setBinReloadCount] = useState(0);
  useEffect(() => {
    if (!accountId) return;
    let isCurrent = true;
    void loadAccountBin(accountId).then((result) => {
      if (isCurrent && result.ok) {
        setBinCount({ accountId, count: result.projects.length });
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [accountId, binReloadCount]);
  // Whether this is Robin's own account, which has the demo activity link
  // (AD #141). Asked once per account.
  const [demoActivityAccess, setDemoActivityAccess] = useState<{
    accountId: string;
    canView: boolean;
  } | null>(null);
  useEffect(() => {
    if (!accountId) return;
    let isCurrent = true;
    void loadDemoActivityAccess().then((canView) => {
      if (isCurrent) setDemoActivityAccess({ accountId, canView });
    });
    return () => {
      isCurrent = false;
    };
  }, [accountId]);
  const context: ScreenContext = {
    account,
    leaveRef,
    refreshBinCount: () => setBinReloadCount((count) => count + 1),
  };

  return (
    <div
      className="app-layout"
      data-sticky-titles={isScreenTitleSticky ? "" : undefined}
    >
      <header>
        <h1>
          {/* Named, as a recorded demo click has no other name for it. */}
          <Link
            to="/dashboard"
            aria-label={logoName}
            onClick={getClickHandler("/dashboard", current)}
          >
            <Logo />
          </Link>
        </h1>
        <AppMenu
          current={current}
          account={account}
          binCount={
            binCount && binCount.accountId === accountId ? binCount.count : 0
          }
          canViewDemoActivity={
            demoActivityAccess?.accountId === accountId &&
            demoActivityAccess.canView
          }
          onBeforeLeave={async () =>
            (await leaveRef.current.onBeforeLeave?.()) ?? true
          }
          onLeaveFailed={() => leaveRef.current.onLeaveFailed?.()}
        />
      </header>
      <Outlet context={context} />
      <DiscoveryHud />
    </div>
  );
}
