// The appearance the person chose (AD #172 Dark Mode): light, dark, or the
// same as their device's, which is the default. app.css holds both values of
// each colour, and the browser picks by the root's color-scheme, so following
// the device needs no script. A choice marks the root, which app.css reads.
import { useSyncExternalStore } from "react";

export const appearances = ["light", "dark", "device"] as const;

export type Appearance = (typeof appearances)[number];

export const appearanceStorageKey = "abodeo-appearance";

export const appearanceAttribute = "data-appearance";

// Runs in the page's head, before the page first appears, so that it never
// appears in the wrong colours first.
export const appearanceScript = `try{
var a=localStorage.getItem(${JSON.stringify(appearanceStorageKey)});
if(a==="light"||a==="dark")document.documentElement.setAttribute(${JSON.stringify(appearanceAttribute)},a)
}catch(e){}`;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readAppearance(): Appearance {
  const value = document.documentElement.getAttribute(appearanceAttribute);
  return value === "light" || value === "dark" ? value : "device";
}

function applyAppearance(appearance: Appearance) {
  if (appearance === "device") {
    document.documentElement.removeAttribute(appearanceAttribute);
  } else {
    document.documentElement.setAttribute(appearanceAttribute, appearance);
  }
  for (const listener of listeners) listener();
}

// Set on the root during the wipe between appearances, so that app.css gives
// it an animation of its own, not the fade between screens.
const wipingClass = "is-wiping-appearance";

let currentWipe: ViewTransition | undefined;

// The new appearance wipes across the page over the old one, where the browser
// can. Otherwise it switches at once.
function wipeToAppearance(appearance: Appearance) {
  if (typeof document.startViewTransition !== "function") {
    applyAppearance(appearance);
    return;
  }
  const root = document.documentElement;
  root.classList.add(wipingClass);
  const wipe = document.startViewTransition(() => applyAppearance(appearance));
  currentWipe = wipe;
  // The wipe is skipped, with the appearance still applied, when another
  // starts or the page is hidden.
  wipe.ready.catch(() => undefined);
  void wipe.finished.finally(() => {
    if (currentWipe === wipe) root.classList.remove(wipingClass);
  });
}

export function chooseAppearance(appearance: Appearance) {
  try {
    if (appearance === "device") localStorage.removeItem(appearanceStorageKey);
    else localStorage.setItem(appearanceStorageKey, appearance);
  } catch {
    // Local storage cannot be reached: the choice lasts until a reload.
  }
  wipeToAppearance(appearance);
}

// The choice in force. The server cannot know it, so the first render shows
// the default.
export function useAppearance() {
  return useSyncExternalStore<Appearance>(
    subscribe,
    readAppearance,
    () => "device",
  );
}
