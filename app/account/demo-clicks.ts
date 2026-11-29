// Every click a demo visitor makes (AD #140 Demo Visit Tracking), described
// by what was clicked, such as button "Next" or field "Title". Never what a
// field holds.
const maxNameLength = 80;

// The controls a click is named after, nearest first.
const controlSelector = [
  "button",
  "a[href]",
  "input",
  "textarea",
  "select",
  "label",
  "summary",
  "option",
  '[role="button"]',
  '[role="link"]',
  '[role="option"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="combobox"]',
].join(", ");

function tidy(text: string | null | undefined) {
  const tidied = (text ?? "").replace(/\s+/g, " ").trim();
  return [...tidied].slice(0, maxNameLength).join("");
}

function describeKind(control: Element) {
  const role = control.getAttribute("role");
  if (role) return role;
  switch (control.tagName.toLowerCase()) {
    case "a":
      return "link";
    case "input":
    case "textarea":
    case "select":
      return "field";
    default:
      return control.tagName.toLowerCase();
  }
}

function isField(control: Element) {
  return (
    control instanceof HTMLInputElement ||
    control instanceof HTMLTextAreaElement ||
    control instanceof HTMLSelectElement
  );
}

// The control's name: its aria-label, a field's label or placeholder, its
// text, or the alt text of an image inside it, as for Get Started.
function nameControl(control: Element) {
  const label = tidy(control.getAttribute("aria-label"));
  if (label) return label;
  if (isField(control)) {
    const fieldLabel = tidy(
      (control as HTMLInputElement).labels?.[0]?.textContent,
    );
    return fieldLabel || tidy(control.getAttribute("placeholder"));
  }
  const text = tidy(control.textContent);
  if (text) return text;
  return tidy(control.querySelector("img[alt]")?.getAttribute("alt"));
}

// What was clicked, such as button "Next", link "Get Started" or, for a
// click on nothing in particular, its tag, such as div.
export function describeClickTarget(target: Element): string {
  if (target.closest(".driver-overlay")) return "tour overlay";
  const control = target.closest(controlSelector);
  if (!control) return target.tagName.toLowerCase();
  const name = nameControl(control);
  return name ? `${describeKind(control)} "${name}"` : describeKind(control);
}
