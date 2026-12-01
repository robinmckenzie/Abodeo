// The two tiles under the title on a phone (AD #175 Project Window On
// Phones): who has the project and when it is due. Each unfolds its picker
// below them, and folds it again.
import { describeDueDate } from "./due-date";
import { DueDateIcon } from "./due-date-icon";
import { findAssigneeName, type Person } from "./people";
import { PersonCircle } from "./person-circle";

export type ProjectPicker = "assignee" | "due-date";

export function ProjectTiles({
  people,
  assignee,
  dueDate,
  openPicker,
  onToggle,
  className,
  style,
}: {
  people: readonly Person[];
  assignee: string;
  dueDate: string | null;
  openPicker: ProjectPicker | null;
  onToggle: (picker: ProjectPicker) => void;
  className: string;
  style: React.CSSProperties;
}) {
  const assigneeName = findAssigneeName(people, assignee);
  return (
    <div className={`project-tiles ${className}`} style={style}>
      <button
        type="button"
        className="project-tile"
        data-project-tile="assignee"
        aria-label={`Assigned to ${assigneeName}`}
        aria-expanded={openPicker === "assignee"}
        onClick={() => onToggle("assignee")}
      >
        <PersonCircle people={people} id={assignee} isSmall />
        <span className="project-tile-name">{assigneeName}</span>
      </button>
      <button
        type="button"
        className="project-tile"
        data-project-tile="due-date"
        aria-label={
          dueDate ? `Due date, ${describeDueDate(dueDate)}` : "No due date"
        }
        aria-expanded={openPicker === "due-date"}
        onClick={() => onToggle("due-date")}
      >
        {dueDate ? <DueDateIcon dueDate={dueDate} /> : "No due date"}
      </button>
    </div>
  );
}

// A picker that slides out from under the tiles, and back when folded. It
// stays mounted, so that the calendar's month and a half-typed person last
// while the project is open.
export function FoldingPicker({
  isOpen,
  children,
}: {
  isOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="project-picker" inert={!isOpen}>
      <div className="project-picker-contents">{children}</div>
    </div>
  );
}
