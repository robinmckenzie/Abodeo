// Chooses the light or dark appearance, or the device's (AD #172 Dark Mode),
// at the foot of the menu. Buttons, not radio buttons in labels, as a click
// on a label is two clicks to the demo's record of them.
import { useId } from "react";

import { appearances, chooseAppearance, useAppearance } from "./appearance";

const names = {
  light: "Light",
  dark: "Dark",
  device: "Device",
} as const;

export function AppearanceControl() {
  const current = useAppearance();
  const headingId = useId();
  return (
    <div className="appearance" role="group" aria-labelledby={headingId}>
      <p id={headingId}>Appearance</p>
      <div className="appearance-choices">
        {appearances.map((appearance) => {
          const fullName =
            appearance === "device" ? "Same as my device" : undefined;
          return (
            <button
              key={appearance}
              type="button"
              aria-pressed={appearance === current}
              aria-label={fullName}
              title={fullName}
              onClick={() => chooseAppearance(appearance)}
            >
              {names[appearance]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
