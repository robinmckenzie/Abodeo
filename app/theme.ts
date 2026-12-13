// Light or dark mode (Live Demo Tweaks). The theme is set as data-theme on the
// root element, which app.css reads. A choice made with the menu's toggle is
// saved in this browser; until then the device's setting is used.
const storageKey = "abodeo-theme";
const themeAttribute = "data-theme";

// Sets the theme before the page first appears, so it never flashes light.
export const themeScript = `try{
var t=localStorage.getItem(${JSON.stringify(storageKey)});
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
document.documentElement.setAttribute(${JSON.stringify(themeAttribute)},t)
}catch(e){}`;

// Switches to the other theme and saves it.
export function toggleTheme() {
  const root = document.documentElement;
  const next = root.getAttribute(themeAttribute) === "dark" ? "light" : "dark";
  root.setAttribute(themeAttribute, next);
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    // Not saved: the switch still applies until the page is reloaded.
  }
}
