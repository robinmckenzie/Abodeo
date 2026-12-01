# AD #175 Project Window On Phones - plan

Branch `175-Project-Window-On-Phones`, from `main` with AD #172 Dark Mode. One commit.

## Approach

**Narrow means 50rem wide or less**, the width where the rest of the app already switches. Held
sideways, the 844px reference phone keeps today's window, as the ticket asks for upright only. Only
the window changes: a project in place, above 50rem, and the tablets in between as they fall.

**Where the parts go.** The assignees and calendar (`.project-form-side`) are outside the group that
holds the title and notes, and that group takes focus as the starting point, so CSS alone cannot put
them between the two (`display: contents` would stop it taking focus). So the form gets one prop,
`isNarrow`, and renders the same side part inside `.project-form-main`, after the title, when it is
true. A new hook, `app/ui/use-is-narrow.ts`, reads `matchMedia("(max-width: 50rem)")`, false where it
is missing (the server and jsdom). The dashboard passes it on when the project is in the window.
Moving the part when the width crosses 50rem loses only a half-typed new person.
The CSS uses the same width, and each says so in a comment.

**Tiles.** `app/projects/project-tiles.tsx`: two buttons, with `aria-expanded`: the person's icon and
name, and the `DueDateIcon` or "No due date". The form holds which picker is unfolded, one at a
time. Both pickers stay mounted, with `hidden` when folded, so that the calendar's month and a
half-typed person last while the project is open. `.assignee-list` sets its own `display`, which
would win over `hidden`, so `.project-form-side > [hidden]` is `display: none`. The tiles arrive in
turn as the form appears; the pickers' parts do not, as their fade would replay at every unfolding.
Tapping the tile again folds it. Choosing a person
(the same one again too), a day or Clear, and a person added, fold it. A failed add does not. The
list is scrolled to the assigned person when it unfolds, as it has no size while folded. A keyboard's
arrow keys move between people by choosing them, so would fold the list: accepted on a phone.

**Window.** At 50rem or less, `.project-window` is `100vw` by `100dvh` with no radius, margin or
limits on its size, 1rem padding, and no gutter kept for a scroll bar. The body is one column. The
footer's buttons wrap if they need to.

**Title and Close stay in view.**
- The title input gets a wrapper, `.project-form-title`, with `display: contents` above 50rem, and
  the rules on `.project-form-main > input` are pointed at it. Below, it is `position: sticky; top: 0`
  in `.project-form-fields`, which is the wrapper's containing block, as the wrappers between are
  already `contents` there. The fields end just above the footer, so it stays to the end.
- Its background and fade are `::before` and `::after`, as `.screen-title` has, but in `--card`, with
  a new `--card-clear` beside `--paper-clear`. They reach over the window's side padding and no
  further. The fade is the gap under the title, so nothing is faded at the start.
- The Close button: the form is a grid, `.project-form-header` and `.project-form-close-area` are
  `contents`, and the button spans every row at the right, at its top, sticky. Its autosave note and
  the heading scroll away. The title leaves the button's room at its right, all the time
  (provisional, for Robin to judge).
- Both are `z-index: 1`, so the tour's highlighted part, later in the page, still dims them.

**The tour** (`tour-project.ts`, `tour-steps.ts`)
- Adding a project: its click on the hidden radio button works as it is, and the tile shows the
  person. It scrolls the tile into view, as the typing before it may have scrolled past.
- Due date: `setTourCalendarOpen(open)` presses the due date's tile if it is not as wanted, and does
  nothing where there are no tiles. The step opens it before waiting for the calendar. The chosen
  day folds it, so right after clicking a day the tour presses the tile again, before React draws
  either, so it does not flicker. This press is made whatever `aria-expanded` says, as that is not
  yet redrawn, so it does not use `setTourCalendarOpen`; it is left out if the day was chosen already
  and so not clicked. The form's change is a function of the previous state for this.
- Back: a step can have `onShownAgain`, run before it is shown without acting. Due date opens the
  calendar; Adding a project folds it.
- Where bubbles go and the keyboard are AD #181's.

## Tests

- `project-form.test.tsx`: with `isNarrow`, the tiles show the choices; each unfolds its picker;
  one at a time; choosing, choosing again, Clear, adding and tapping again fold it; nothing changes
  on folding; without `isNarrow` there are no tiles. That a folded picker takes no room is for the
  browser check, as jsdom does not load `app.css`.
- `use-is-narrow`: follows a change; false without `matchMedia`.
- Tour tests: Due date leaves the calendar open with the day marked; Back opens and folds it.

## Checks

- Build, typecheck, lint and tests.
- Headless Chrome, as the handover comment on AD #175 describes (no `.env.local`, made-up answers), at
  390 by 844 with touch, light and dark: both windows, every criterion, by measured positions, with a
  long project scrolled. Real mouse or touch presses. Check that a task's list of people, its menus
  and the photo viewer show above the title. No sideways scrolling, apart from inside task rows.
- The tour's Adding a project and Due date steps at 390px, including Back, as far as the made-up
  answers allow.
- Desktop, 1280 and 1600 wide, `main` against the branch, both windows and in place: identical
  screenshots, light and dark. The sideways phone (844 by 390) unchanged.
- Safari's behaviour (sticky, `100dvh`, the keyboard over the title) is for Robin on an iPhone.

## Assumptions

- 50rem, and the room kept for Close beside the title.
- Crossing 50rem with a project open, beyond not losing what is typed in the project, is a rare case.

Codex plan review: one round, 1 December 2026, two P2 findings, both fixed above (the tour's press
after choosing a day; `hidden` against `.assignee-list`). No second round, as both fixes are small.
