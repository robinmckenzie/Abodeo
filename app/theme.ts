// Light or dark mode (Live Demo Tweaks). The theme is set as data-theme on the
// root element, which app.css reads. A choice made with the menu's toggle is
// saved in this browser; until then the device's setting is used.
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const storageKey = "abodeo-theme";
const themeAttribute = "data-theme";

// Sets the theme before the page first appears, so it never flashes light.
export const themeScript = `try{
var t=localStorage.getItem(${JSON.stringify(storageKey)});
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
document.documentElement.setAttribute(${JSON.stringify(themeAttribute)},t)
}catch(e){}`;

export function getOtherTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

const listeners = new Set<() => void>();

function readTheme(): Theme {
  return document.documentElement.getAttribute(themeAttribute) === "dark"
    ? "dark"
    : "light";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The theme shown, and a function that switches to the other and saves it.
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light");
  const toggleTheme = () => {
    const next = getOtherTheme(readTheme());
    document.documentElement.setAttribute(themeAttribute, next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Not saved: the switch still applies until the page is reloaded.
    }
    listeners.forEach((listener) => listener());
  };
  return { theme, toggleTheme };
}
