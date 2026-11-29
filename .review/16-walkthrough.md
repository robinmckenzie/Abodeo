# AD #16 Simple Projects - code walkthrough

PR #28, branch `16-Create-view-and-edit-simple-projects-with-notes-and-an-assigned-to-field`, at e120335.

Every file under `app/projects/` and `app/keyboard.ts` is new. The other files are changes to existing code. In the brackets, "new" means code this PR adds and "unchanged code" means code that was already there.

## Paths, in the order the code runs

### 1. A first visit: welcome screen, then Get Started

1. The page's head runs [hasProjectsScript](../app/projects/project-storage.ts#L135) (project-storage.ts, lines 135-140, new), placed by [root.tsx](../app/root.tsx#L30) (lines 30-32, new). There are no projects, so it marks nothing.
2. [Home](../app/routes/home.tsx#L34) (home.tsx, lines 34-59, new) checks [hasSavedProjects](../app/projects/project-storage.ts#L115) (lines 115-121, new), finds none and leaves the welcome screen as it was.
3. Get Started's link now carries [state openAddProject](../app/routes/home.tsx#L80) (line 80, new).
4. On the dashboard, [isAddProjectDue](../app/routes/dashboard.tsx#L175) (dashboard.tsx, lines 175-196, new) waits until the crossfade ends, opens the Add project form once for that history entry, then clears the state so a reload does not open it again.

### 2. A returning visitor

1. [hasProjectsScript](../app/projects/project-storage.ts#L135) finds an `abodeo-project:` key and marks `<html data-has-projects>` before the first paint, so [the CSS](../app/app.css#L885) (app.css, lines 885-915, new) hides Get Started and the panels and starts the `returning-clock` animation on the logo.
2. [Home's layout effect](../app/routes/home.tsx#L34) (lines 34-59, new) sets the same mark again, for a visit to this screen from within the app, and waits for the clock to finish, or uses the [1.4 s timer](../app/routes/home.tsx#L107) (line 107, new) where the browser can't report the animation. It then replaces the welcome screen with /dashboard, so Back leaves the app.
3. `/?welcome` skips all of this through [isWelcomeRequested](../app/projects/project-storage.ts#L125) (lines 125-127, new).

### 3. The dashboard loads its projects

1. [useProjects](../app/projects/use-projects.ts#L41) (use-projects.ts, lines 41-43, new) gives null on the server and while hydrating, then [loadProjects](../app/projects/project-storage.ts#L27) (project-storage.ts, lines 27-41, new).
2. loadProjects reads each key through [parseProject](../app/projects/projects.ts#L67) (projects.ts, lines 67-92, new). Anything damaged, incomplete or from a later version counts as unreadable and is left alone. The rest is [sorted oldest first](../app/projects/projects.ts#L95) (lines 95-100, new).
3. [subscribe](../app/projects/use-projects.ts#L28) (lines 28-38, new) reloads when another tab saves (the `storage` event) and when the dashboard starts listening.
4. The dashboard [renders the list](../app/routes/dashboard.tsx#L280) (dashboard.tsx, lines 280-368, new), with the notices for blocked storage and unreadable projects. Each project is a [ProjectBar](../app/projects/project-bar.tsx#L21) (project-bar.tsx, lines 21-67, new).

### 4. Adding a project

1. Add project calls [openNewProject](../app/routes/dashboard.tsx#L124) (dashboard.tsx, lines 124-134, new), which sets `open` with id null and the [default fields](../app/projects/projects.ts#L28) (projects.ts, lines 28-32, new).
2. In the floating window, [ProjectWindow](../app/projects/project-window.tsx#L5) (project-window.tsx, new) opens a modal dialog before the form focuses its title.
3. [ProjectForm](../app/projects/project-form.tsx#L10) (project-form.tsx, new) shows the fields. Typing calls [changeOpenProject](../app/routes/dashboard.tsx#L198) (dashboard.tsx, lines 198-205, new), which only updates `open.values` for a new project.
4. Create or Enter calls [createOpenProject](../app/routes/dashboard.tsx#L207) (lines 207-224, new), then [createProject](../app/projects/project-storage.ts#L43) (project-storage.ts, lines 43-58, new) and [writeProject](../app/projects/project-storage.ts#L86) (lines 86-93, new). A failure shows a message and keeps the typing.
5. Cancel, the X or Esc calls [closeProject](../app/routes/dashboard.tsx#L108) (lines 108-116, new), which returns focus to Add project.

### 5. Opening and editing a project

1. A bar's click calls [openProject](../app/routes/dashboard.tsx#L136) (dashboard.tsx, lines 136-172, new) with the bar's height. It creates an [autosaver](../app/projects/autosave.ts#L22) (autosave.ts, new) whose save is [saveProjectChanges](../app/projects/project-storage.ts#L63) (project-storage.ts, lines 63-82, new).
2. The form [focuses just before the title](../app/projects/project-form.tsx#L40) (project-form.tsx, lines 40-55, new).
3. Each change goes to the autosaver through [changeOpenProject](../app/routes/dashboard.tsx#L198). The autosaver saves after 0.5 s, or [straight away](../app/projects/autosave.ts#L44) (autosave.ts, lines 44-63, new) for an assignee, a field losing focus, closing, [leaving the page](../app/routes/dashboard.tsx#L88) (dashboard.tsx, lines 88-100, new) or leaving the dashboard.
4. saveProjectChanges reads the saved project again and writes only the changed fields onto it, so another tab's other fields are kept.
5. A failed save puts the changes back for the next try. [onStatus](../app/routes/dashboard.tsx#L145) (dashboard.tsx, lines 145-157, new) shows "Not saved" in the form and marks the bar "Last changes not saved".

### 6. In place: expanding, squashing and switching

1. With the in-place presentation, the open project's bar is replaced by an [ExpandedProjectBar](../app/projects/project-bar.tsx#L83) (project-bar.tsx, lines 83-223, new) holding the same form, [keyed by its opening](../app/routes/dashboard.tsx#L318) (dashboard.tsx, lines 318-331, new).
2. [Expanding](../app/projects/project-bar.tsx#L146) (lines 146-162, new) animates from the bar's height to the full height. [Squashing](../app/projects/project-bar.tsx#L164) (lines 164-187, new) animates back, then calls onCollapse.
3. Opening another project calls [closeForNextProject](../app/routes/dashboard.tsx#L119) (dashboard.tsx, lines 119-122, new), which moves the open project into `closing`. [renderClosingBar](../app/routes/dashboard.tsx#L255) (lines 255-278, new) shows it frozen and inert, with the same key, and [isClosing](../app/projects/project-bar.tsx#L191) (project-bar.tsx, lines 191-194, new) makes it squash.
4. Adding a project in place: [isAddingInPlace](../app/routes/dashboard.tsx#L227) (dashboard.tsx, lines 227-230, new) makes the other bars and Add project inert. The new bar [has no arrow](../app/routes/dashboard.tsx#L344) (lines 342-358, new) and [scrolls the page to its end](../app/projects/project-bar.tsx#L119) (project-bar.tsx, lines 119-144, new) while it expands.

### 7. Switching presentation with E

1. [useSwitchPresentationKey](../app/projects/presentation.ts#L52) (presentation.ts, lines 52-66, new) ignores E typed into a field, then calls [switchPresentation](../app/projects/presentation.ts#L29) (lines 29-37, new), which stores the choice.
2. The dashboard re-renders with the other container around the same `open` values. [focusFieldRef](../app/routes/dashboard.tsx#L72) (dashboard.tsx, line 72, new) returns focus to the field last used.

## Steps, in dependency order

1. **The project model:** [projects.ts](../app/projects/projects.ts) (new). Fields, assignees, the saved form and its version, and parsing. It has no storage code, so the same rules can serve a database later.
2. **Storage:** [project-storage.ts](../app/projects/project-storage.ts) (new). The only code that touches saved projects: one key per project, async save functions, failures reported by reason, and the head script.
3. **The list in React:** [use-projects.ts](../app/projects/use-projects.ts) (new). A small store over storage, refreshed after saves and by other tabs.
4. **Autosave:** [autosave.ts](../app/projects/autosave.ts) (new). No React. It holds unsaved changes, merges failed ones back and reports status. Empty titles are dropped here, so the last valid title is kept.
5. **The shared key helper:** [keyboard.ts](../app/keyboard.ts) (new), moved out of [tuning-panel.tsx](../app/tuning-panel.tsx#L8) (unchanged code apart from the move) so the dashboard needn't load the panel. [fade-tuning-panel.tsx](../app/fade-tuning-panel.tsx#L8) only changes its import.
6. **The presentation switch:** [presentation.ts](../app/projects/presentation.ts) (new). Meant to be deleted once one presentation wins.
7. **The form:** [project-form.tsx](../app/projects/project-form.tsx) (new). Shared by both containers. It knows nothing about saving: it reports changes and closing through props. Note [arriveAt](../app/projects/project-form.tsx#L200) (lines 196-202, new) for the fade-in order, and [showsAutosaveNote](../app/projects/project-form.tsx#L58) (line 58, new).
8. **The floating window:** [project-window.tsx](../app/projects/project-window.tsx) (new).
9. **Bars:** [project-bar.tsx](../app/projects/project-bar.tsx) (new). The collapsed bar, then the expanding one, with its four layout effects: keeping the latest onCollapse, tracking whether it's mounted, scrolling, and expanding.
10. **The dashboard:** [dashboard.tsx](../app/routes/dashboard.tsx) (new apart from the logo and header). The state is `open`, `closing` and `unsavedIds`. Everything else in the paths above meets here.
11. **The welcome screen:** [root.tsx](../app/root.tsx#L18) (lines 18-20 and 30-32, new) and [home.tsx](../app/routes/home.tsx#L34) (lines 34-59, 80 and 105-107, new; the rest unchanged code).
12. **CSS:** [app.css](../app/app.css#L303) (lines 303-915, new apart from the welcome screen's rules from line 790): the dashboard's layout from line 303, bars from 394, the expanded bar from 466, the form from 520, the arriving fade from 636, and the returning visitor from 885.
13. **The T panel:** [assignee-tuning-panel.tsx](../app/projects/assignee-tuning-panel.tsx) (new). Development-only, so no tests.
14. **Tests:** [projects.test.ts](../app/projects/projects.test.ts), [project-storage.test.ts](../app/projects/project-storage.test.ts), [autosave.test.ts](../app/projects/autosave.test.ts), [project-form.test.tsx](../app/projects/project-form.test.tsx), [dashboard.test.tsx](../app/routes/dashboard.test.tsx) and [home.test.tsx](../app/routes/home.test.tsx). 81 in all.
15. **Notes:** [FUTURE_CONSIDERATIONS.md](../FUTURE_CONSIDERATIONS.md#L21) (lines 21-33, revised): autosave with a database, and the accepted two-tab limitation.

## Worth a look

- **Code that's now unreachable:** the code for a new project squashing closed while another opens ([renderClosingBar](../app/routes/dashboard.tsx#L255) for id null, and [the new-project bars array](../app/routes/dashboard.tsx#L342) (lines 342-358)). Locking the page while adding in place means a user can no longer reach it. It's kept, with its test, as a safeguard. It could be removed to simplify.

## Process ideas raised during the review

(None yet.)
