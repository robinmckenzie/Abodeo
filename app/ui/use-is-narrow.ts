// Whether the window is at most 50rem wide, where the project's window is
// laid out for a phone (AD #175 Project Window On Phones). app.css switches
// at the same width, and the two must be changed together.
import { useSyncExternalStore } from "react";

const narrowQuery = "(max-width: 50rem)";

function subscribe(listener: () => void) {
  const query = window.matchMedia?.(narrowQuery);
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
}

// Not narrow where matchMedia is missing, and on the server.
export function useIsNarrow() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(narrowQuery).matches ?? false,
    () => false,
  );
}
