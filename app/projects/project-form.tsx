// The Add project form and an opened project's details. Both presentations,
// the floating window and the expanding bar, show this same form, so that
// they behave the same and either can be removed later without touching it.
import { useEffect, useId, useRef, useState } from "react";

import { BinIcon, CloseIcon } from "../ui/icons";
import { AssigneeIcon } from "./assignee-icon";
import { DueDatePicker } from "./due-date-picker";
import {
  describePerson,
  findSubtitle,
  isKnownAssignee,
  personNameMaxLength,
  unassignedName,
  type Person,
} from "./people";
import { PersonCircle } from "./person-circle";
import { describePersonFailure, type PersonFailure } from "./people-messages";
import {
  FoldingPicker,
  ProjectTiles,
  type ProjectPicker,
} from "./project-tiles";
import { hasTitle, unassignedId, type ProjectFields } from "./projects";
import { createTasks, readTaskEntries, type Task } from "./tasks";

export type FormMessage = { text: string; isError: boolean } | null;

// How many places the parts of the form arrive in turn. A long list of people
// does not delay the rest.
const maxArrivalPlace = 4;

// Adds a new person and chooses them for the project.
export type AddPerson = (
  name: string,
) => Promise<
  { ok: true; person: Person } | { ok: false; reason: PersonFailure }
>;

export function ProjectForm({
  values,
  isNew,
  isReadOnly = false,
  people,
  onAddPerson,
  projectKey,
  message,
  messageActions,
  getFocusField,
  onChange,
  onFieldFocus,
  onFieldBlur,
  onCreate,
  onClose,
  onDelete,
  getCalendarDate,
  onCalendarDateChange,
  hasCloseButton = true,
  isNarrow = false,
  tasks,
  images,
  appointments,
}: {
  values: ProjectFields;
  isNew: boolean;
  // While an account's project loads its latest copy, it can be read and
  // closed but not changed.
  isReadOnly?: boolean;
  // Who the project can be assigned to, besides Unassigned (AD #61 Manage
  // People). Without onAddPerson, there is no box to add someone.
  people: readonly Person[];
  onAddPerson?: AddPerson;
  // Tells which project is open, so that a person added while another project
  // is opened is not assigned to it.
  projectKey?: string;
  message: FormMessage;
  // Buttons beside the message, such as for choosing which version to keep.
  messageActions?: React.ReactNode;
  // The field to focus when the form appears: title, notes or assignee, or
  // "start" for a point just before the title, from which Tab goes into it.
  getFocusField: () => string;
  onChange: (changes: Partial<ProjectFields>) => void;
  onFieldFocus: (name: string) => void;
  onFieldBlur: () => void;
  onCreate: () => void;
  onClose: () => void;
  // Asks to delete the opened project (AD #62 Delete Projects). Without it,
  // there is no Delete button.
  onDelete?: () => void;
  // The calendar's day, kept outside the form, as the field to focus is, so
  // that switching presentation shows the same month and day.
  getCalendarDate?: () => string | null;
  onCalendarDateChange?: (date: string) => void;
  // False where the container closes the form its own way, as the in-place
  // bar does with its collapse arrow.
  hasCloseButton?: boolean;
  // In a window as narrow as a phone (AD #175 Project Window On Phones), the
  // assignees and calendar go below the title, folded under two tiles.
  isNarrow?: boolean;
  // An opened project's tasks, shown below its notes.
  tasks?: React.ReactNode;
  // An opened project's images, shown below its notes.
  images?: React.ReactNode;
  // An opened project's appointments, shown below its tasks. Where the window
  // is wide, the tasks and appointments are a third column.
  appointments?: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  const onChangeRef = useRef(onChange);
  const projectKeyRef = useRef(projectKey);
  const isMountedRef = useRef(true);
  useEffect(() => {
    onChangeRef.current = onChange;
    projectKeyRef.current = projectKey;
  });
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const assigneeOptionsRef = useRef<HTMLDivElement>(null);
  const isScrollPending = useRef(false);
  // The picker unfolded from its tile, when narrow.
  const [openPicker, setOpenPicker] = useState<ProjectPicker | null>(null);
  const [calendarDate] = useState(() => getCalendarDate?.() ?? null);
  const options: Person[] = [
    { id: unassignedId, name: unassignedName },
    ...people,
  ];
  // A newly added person is at the foot of the list: scroll it into view.
  useEffect(() => {
    const list = assigneeOptionsRef.current;
    if (!list || !isScrollPending.current) return;
    isScrollPending.current = false;
    list.scrollTop = list.scrollHeight;
  }, [people.length]);
  // Someone no longer in the list shows as Unassigned.
  const assigned = isKnownAssignee(people, values.assignee)
    ? values.assignee
    : unassignedId;

  // Focuses the field on appearing only, not when it changes. A new project
  // focuses it without scrolling, as in place its bar scrolls the page to
  // show it, and the browser would otherwise jump to it on the first frame.
  // Of a group sharing a name, such as the assignees or the calendar's days,
  // it focuses the one that Tab would reach.
  useEffect(() => {
    const field = getFocusField();
    formRef.current
      ?.querySelector<HTMLElement>(
        field === "start"
          ? ".project-form-fields"
          : `[name="${field}"]:is(:checked, :not([type=radio])):not([tabindex="-1"])`,
      )
      ?.focus({ preventScroll: isNew });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On appearing, or when unfolded from its tile, scrolls the assignees so
  // that the assigned person is at the top, or as near as the end of the list
  // allows. Not as it folds, where the jump would show. After the focus
  // above, which would otherwise only bring them into view. The offsets
  // ignore the arrival animation's movement.
  const isAssigneeListOpen = openPicker === "assignee";
  useEffect(() => {
    if (isNarrow && !isAssigneeListOpen) return;
    const list = assigneeOptionsRef.current;
    const option = list
      ?.querySelector<HTMLElement>(`input[name="assignee"]:checked`)
      ?.closest<HTMLElement>(".assignee-option");
    if (!list || !option) return;
    list.scrollTop = option.offsetTop - list.offsetTop;
  }, [isNarrow, isAssigneeListOpen]);

  // A field cannot take focus while the form is read-only, so the starting
  // point is focused once it can be changed, unless focus has moved since.
  const wasReadOnlyRef = useRef(isReadOnly);
  useEffect(() => {
    const wasReadOnly = wasReadOnlyRef.current;
    wasReadOnlyRef.current = isReadOnly;
    if (!wasReadOnly || isReadOnly) return;
    const form = formRef.current;
    if (form?.contains(document.activeElement)) return;
    if (document.activeElement && document.activeElement !== document.body) {
      return;
    }
    form
      ?.querySelector<HTMLElement>(".project-form-fields")
      ?.focus({ preventScroll: true });
  }, [isReadOnly]);

  // Only for an opened project, as a new one is saved by Create, and not
  // while a save has failed, which the form reports. It sits under the
  // close button, so goes with it.
  const showsAutosaveNote = hasCloseButton && !isNew && !message?.isError;

  const assigneeList = (
    <fieldset className="assignee-list">
      <legend>Assigned to</legend>
      <div className="assignee-options" ref={assigneeOptionsRef}>
        {options.map((assignee, index) => (
          <label
            key={assignee.id}
            className="assignee-option arrives-in-turn"
            style={arriveAt(index)}
          >
            <input
              type="radio"
              name="assignee"
              value={assignee.id}
              checked={assigned === assignee.id}
              onChange={() => onChange({ assignee: assignee.id })}
              // Unassigned shows as chosen for someone no longer in the
              // list, so choosing it again changes nothing by itself.
              // Choosing anyone, even again, folds the list when narrow.
              onClick={() => {
                if (
                  assigned === assignee.id &&
                  values.assignee !== assignee.id
                ) {
                  onChange({ assignee: assignee.id });
                }
                setOpenPicker(null);
              }}
            />
            <AssigneeIcon isSelected={assigned === assignee.id} />
            <PersonCircle people={people} id={assignee.id} isSmall />
            <span>
              {describePerson(assignee)}
              {findSubtitle(assignee) && (
                <span className="assignee-job-title">
                  {findSubtitle(assignee)}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
      {onAddPerson && (
        <AddPersonBox
          place={options.length}
          onAdd={async (name) => {
            const startedFor = projectKeyRef.current;
            // Set first, as the list may grow before the call returns.
            isScrollPending.current = true;
            const result = await onAddPerson(name);
            if (!result.ok) isScrollPending.current = false;
            // The latest onChange, as the form may have changed while
            // the person was being added.
            if (
              result.ok &&
              isMountedRef.current &&
              projectKeyRef.current === startedFor
            ) {
              onChangeRef.current({ assignee: result.person.id });
              setOpenPicker(null);
            }
            return result;
          }}
        />
      )}
    </fieldset>
  );

  const calendar = (
    <DueDatePicker
      value={values.dueDate}
      onChange={(dueDate) => {
        onChange({ dueDate });
        setOpenPicker(null);
      }}
      startDate={calendarDate}
      onActiveDateChange={onCalendarDateChange}
      className="arrives-in-turn"
      style={arriveAt(options.length + (onAddPerson ? 1 : 0))}
    />
  );

  // The two, folded under their tiles when narrow.
  const side = (
    <div className="project-form-side">
      {isNarrow ? (
        <>
          <ProjectTiles
            people={people}
            assignee={values.assignee}
            dueDate={values.dueDate}
            openPicker={openPicker}
            onToggle={(picker) =>
              setOpenPicker((open) => (open === picker ? null : picker))
            }
            className="arrives-in-turn"
            style={arriveAt(2)}
          />
          <FoldingPicker isOpen={openPicker === "assignee"}>
            {assigneeList}
          </FoldingPicker>
          <FoldingPicker isOpen={openPicker === "due-date"}>
            {calendar}
          </FoldingPicker>
        </>
      ) : (
        <>
          {assigneeList}
          {calendar}
        </>
      )}
    </div>
  );

  return (
    <form
      ref={formRef}
      className="project-form"
      aria-labelledby={`${id}-heading`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isNew) onCreate();
      }}
      onKeyDown={(event) => {
        // Not when a field has used Esc itself, as a task's title does to
        // cancel its edit.
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
      onFocus={(event) => {
        const name = event.target.getAttribute("name");
        if (name) onFieldFocus(name);
      }}
      onBlur={onFieldBlur}
    >
      <div
        className={
          showsAutosaveNote
            ? "project-form-header has-autosave-note"
            : "project-form-header"
        }
      >
        <h2 id={`${id}-heading`}>{isNew ? "Add project" : "Project"}</h2>
        {hasCloseButton && (
          <div className="project-form-close-area">
            <button
              type="button"
              className="icon-button project-form-close"
              aria-label="Close"
              onClick={onClose}
            >
              <CloseIcon />
            </button>
            {showsAutosaveNote && (
              <p className="project-form-autosave">
                Changes saved <span>automatically.</span>
              </p>
            )}
          </div>
        )}
      </div>
      <div
        className={
          isReadOnly ? "project-form-body is-read-only" : "project-form-body"
        }
        inert={isReadOnly}
      >
        {!isNarrow && side}
        {/* Focusable only from code, as the starting point for an opened
            project: Tab goes from it into the title, and screen readers
            announce the project. */}
        <div
          className="project-form-fields"
          tabIndex={-1}
          role="group"
          aria-labelledby={`${id}-heading`}
        >
          <div className="project-form-main">
            <label htmlFor={`${id}-title`}>Title</label>
            <div className="project-form-title">
              <input
                id={`${id}-title`}
                className="field arrives-in-turn"
                style={arriveAt(1)}
                name="title"
                value={values.title}
                autoComplete="off"
                onChange={(event) => onChange({ title: event.target.value })}
              />
            </div>
            {!isNew && !hasTitle(values.title) && (
              <p className="project-form-hint">
                A project needs a title, so its last title is kept.
              </p>
            )}
            {isNarrow && side}
            <label
              htmlFor={`${id}-notes`}
              className="arrives-in-turn"
              style={arriveAt(2)}
            >
              Notes
            </label>
            <textarea
              id={`${id}-notes`}
              className="field arrives-in-turn"
              style={arriveAt(3)}
              name="notes"
              rows={8}
              value={values.notes}
              onChange={(event) => onChange({ notes: event.target.value })}
            />
          </div>
          <div className="project-form-third">
            {isNew && (
              <NewProjectTasks
                tasks={values.tasks}
                onChange={(tasks) => onChange({ tasks })}
              />
            )}
            {tasks}
            {appointments}
          </div>
          {images}
        </div>
      </div>
      <div
        className={
          !isNew && onDelete
            ? "project-form-footer has-delete"
            : "project-form-footer"
        }
      >
        {!isNew && onDelete && (
          <button
            type="button"
            className="button-delete button-small project-form-delete"
            disabled={isReadOnly}
            onClick={onDelete}
          >
            <BinIcon />
            Delete project
          </button>
        )}
        <p
          className={message?.isError ? "project-form-error" : undefined}
          role={message?.isError ? "alert" : "status"}
        >
          {message?.text}
        </p>
        {messageActions && (
          <div className="project-form-message-actions">{messageActions}</div>
        )}
        {isNew && (
          <>
            <button
              type="button"
              className="button-secondary project-form-cancel"
              onClick={onClose}
            >
              Cancel
            </button>
            <button type="submit" className="button-main">
              Create
            </button>
          </>
        )}
      </div>
    </form>
  );
}

// The Add project form's box for tasks, one per line. The project has no
// saved form yet, so the lines only become its tasks when Create saves it.
// The text is kept here, as a line cannot be read back from a task without
// losing what was typed, and starts from the form's tasks so that switching
// presentation keeps it.
function NewProjectTasks({
  tasks,
  onChange,
}: {
  tasks: Task[];
  onChange: (tasks: Task[]) => void;
}) {
  const id = useId();
  const [text, setText] = useState(() =>
    tasks.map((task) => task.title).join("\n"),
  );
  return (
    <section
      className="task-section new-project-tasks"
      aria-labelledby={`${id}-heading`}
    >
      <h3 id={`${id}-heading`} className="task-heading">
        Tasks
      </h3>
      <textarea
        className="field task-entry"
        name="tasks"
        rows={3}
        value={text}
        placeholder="Add tasks, one per line"
        aria-label="Add tasks, one per line"
        onChange={(event) => {
          setText(event.target.value);
          // A new project's tasks all start not done, even if a line is
          // written as a checked box.
          onChange(
            createTasks(
              readTaskEntries(event.target.value).map(({ title }) => ({
                title,
                isDone: false,
              })),
            ),
          );
        }}
      />
    </section>
  );
}

// As the form appears, parts of it arrive one after another, timed by their
// place in the sequence: the assignees down the left, then the calendar
// below them, and alongside them the title field, the notes label and the
// notes box, after the title's label, which shows at once with the first
// assignee.
function arriveAt(place: number) {
  return {
    "--arrival": Math.min(place, maxArrivalPlace),
  } as React.CSSProperties;
}

// A text box below the people, to add someone and choose them at once. Enter
// adds them, and does not create or save the project. Also shown in a task's
// list of people (AD #128), where it does not arrive in turn.
export function AddPersonBox({
  place,
  label = "Add a person",
  onAdd,
}: {
  place?: number;
  label?: string;
  onAdd: (
    name: string,
  ) => Promise<{ ok: true } | { ok: false; reason: PersonFailure }>;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<PersonFailure | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const add = async () => {
    if (isAdding) return;
    setIsAdding(true);
    const result = await onAdd(name);
    setIsAdding(false);
    if (result.ok) {
      setName("");
      setProblem(null);
    } else {
      setProblem(result.reason);
    }
  };

  return (
    <div
      className={
        place === undefined ? "assignee-add" : "assignee-add arrives-in-turn"
      }
      style={place === undefined ? undefined : arriveAt(place)}
    >
      <input
        id={id}
        name="new-person"
        className="field task-entry"
        value={name}
        placeholder="Add a person"
        aria-label={label}
        maxLength={personNameMaxLength + 10}
        autoComplete="off"
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => {
          setName(event.target.value);
          setProblem(null);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          void add();
        }}
      />
      {problem && (
        <p id={`${id}-problem`} className="assignee-add-error" role="alert">
          {describePersonFailure(problem)}
        </p>
      )}
    </div>
  );
}
