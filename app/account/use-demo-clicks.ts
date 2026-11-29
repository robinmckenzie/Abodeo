// Records a demo visitor's clicks (AD #140 Demo Visit Tracking).
import { useEffect } from "react";

import type { DemoEventReport } from "./account-api";
import { reportDemoEvent } from "./account-client";
import { describeClickTarget } from "./demo-clicks";

// Reports every click the visitor makes while isActive. It listens at the
// window before anything else, so that a click the page stops is still
// heard, and leaves out the tour's own simulated clicks, which are not
// trusted.
export function useDemoClicks(
  isActive: boolean,
  report: (event: DemoEventReport) => void = reportDemoEvent,
) {
  useEffect(() => {
    if (!isActive) return;
    const listen = (event: MouseEvent) => {
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      report({ kind: "click", target: describeClickTarget(event.target) });
    };
    window.addEventListener("click", listen, true);
    return () => window.removeEventListener("click", listen, true);
  }, [isActive, report]);
}
