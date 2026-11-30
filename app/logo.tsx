// The logo, in the artwork for the appearance in force (AD #172 Dark Mode).
// Both images are on the page and app.css shows one, so that the other is
// already loaded when the person switches.
import darkLogo from "./images/abodeo-home-logo-dark.webp";
import lightLogo from "./images/abodeo-home-logo.jpeg";

export const logoName = "Abodeo - Your home, sorted.";

const size = { width: 997, height: 868 };

export function Logo() {
  return (
    <span role="img" aria-label={logoName}>
      <img className="logo-light" src={lightLogo} alt="" {...size} />
      <img className="logo-dark" src={darkLogo} alt="" {...size} />
    </span>
  );
}
