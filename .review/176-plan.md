# AD #176 Task Rows On Phones - plan

Branch `176-Task-Rows-On-Phones`, from `main`. One commit.

## Approach

**Phone means** 50rem wide or less, or a touch screen at most 500px high:
`(max-width: 50rem), (hover: none) and (max-height: 500px)`. So 390 by 844 and 844 by 390 get the same
row. Only CSS decides what shows. Both forms of the assignee are in the page, and one is hidden, so
no component needs to know the width.

**Row** (`app.css`, only under `.task`, as the People rows share `.task-drag` and `.task-controls`)
- Handle, add photos and delete are 44px, the size AD #180 Touch And Typing Comfort uses. The icons
  keep their size. The handle and delete are always shown, and move up and move down are hidden.
- Add photos is hidden in a row that has photos (`:has(.task-photos)`), as the dialog the thumbnail
  opens has its own Add photos.
- The title's padding makes one line 44px high. The checkbox, photos and circle are level with that
  first line, as today.
- Estimated title width in the 390px window: 127px with photos, 139px without. To be measured.
- `.task-list` has no maximum height and no scrolling of its own.
- The handle takes no text selection or iPhone callout, which a long press would start.

**Scrolling while dragging** (`task-list.tsx`). Where the list scrolls by itself (its computed
`overflow-y` is `auto`), nothing changes. Otherwise what scrolls is the project window, or the page
for a project in place, and the top edge used is the foot of the sticky title, as the title covers
the rows above it. A small function finds both. `calculateDragScroll` is unchanged. After adding
tasks, the box for adding is kept in view already, by `scrollIntoView`.

**Circle.** `app/projects/person-initials.ts`, without any user interface:
- `findInitials(person)`: the first letters of the first and last words of `describePerson`, in upper
  case; one letter for one word.
- `findPersonColour(people, id)`: an index from 0 to 7. Taking those with the same initials in order
  of id, each takes the colour its id hashes to, or the next free one. So reordering the list changes
  nothing, nothing is saved, and colours are the same on every device. Adding, removing or renaming
  someone can change the colour of a person with the same initials: accepted, as it is rare.
  More than eight people with the same initials would share colours: a rare case.

`app/projects/person-circle.tsx` draws it, 36px, with white text on one of eight new colours
`--person-1` to `--person-8`, dark enough for white text in both appearances, and provisional for
Robin to judge. Unassigned is an empty circle with a thin line.
- In `task-assignee-picker.tsx` it is inside the same button, beside the name, which is hidden on a
  phone. The button's label, the list, and so the tour's use of them are unchanged.
- On the People screen it takes the place of the person's outline on a phone.

Not changed: the list of people in the picker, the project's tiles, the People screen's own handle and
arrows, and the tour's bubbles (AD #181 Demo Tour On Phones).

## Tests

- `person-initials.test.ts`: one word, several words, a job title alone; same initials get different
  colours; reordering changes none; a colour is the same whoever else with other initials is there.
- `task-assignee-picker`: the button holds the initials and the name, and Unassigned has no initials.
- Finding what scrolls: the list where it scrolls itself, the window otherwise.

## Checks

- Build, typecheck, lint and tests (`npm ci` first, as `driver.js` is missing from `C:\dev\Abodeo`).
- Headless Chrome at 390 by 844 and 844 by 390 with touch, light and dark, by measured positions: each
  criterion, with and without photos, long names and titles, editing a title, and the People screen.
- Desktop, 1280 wide: task rows and People identical to `main`, by screenshots.
- Dragging by touch and window scrolling are for Robin on an iPhone, as emulation does not show them
  reliably. Also for Robin: adding a person from a task's list, which closes when the page scrolls,
  as the iPhone keyboard may make it do. That is as today, and is not changed here.

## Assumptions

- The colours, and 36px for the circle.
- A phone held sideways gets the same row.

Optional Codex plan review: skipped, as the change is mostly styling and saves nothing.
