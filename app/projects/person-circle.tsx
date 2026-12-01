// A circle in a person's colour with their initials, or an empty one for
// Unassigned. Always beside or inside something that says who it is. Only
// shown on a phone, by app.css, which also draws the initials, so that they
// are not part of a button's text (AD #176 Task Rows On Phones).
import type { Person } from "./people";
import { findInitials, findPersonColour } from "./person-initials";

export function PersonCircle({
  people,
  id,
  isSmall = false,
}: {
  people: readonly Person[];
  id: string;
  // Beside a name, rather than in place of one.
  isSmall?: boolean;
}) {
  const className = isSmall ? "person-circle is-small" : "person-circle";
  const person = people.find((other) => other.id === id);
  if (!person) {
    return <span className={`${className} is-unassigned`} aria-hidden="true" />;
  }
  const colour = findPersonColour(people, person) + 1;
  return (
    <span
      className={className}
      data-initials={findInitials(person)}
      style={{ background: `var(--person-${colour})` }}
      aria-hidden="true"
    />
  );
}
