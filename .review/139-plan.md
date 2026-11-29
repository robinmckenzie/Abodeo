# AD #139 Demo Tour - plan

Agent: Claude Code. Written 18 November 2026, revised 21 November 2026 after two plan reviews and Robin's decisions 26-29. Branch `139-Demo-Tour`. No code written yet.

Follows the ticket body (Agreed) and decisions 1-16 and 20-29 in its comments (there are no decisions 17-19). Left to this plan by those comments: how the automatic start and Restart enter the tour, how the tour handles each Google Calendar failure state, and how the typing reaches the form. AD #138 Demo Entry And Seed (PR #157) is the source for `/demo`, the seed and the demo calendar.

## What the code gives today (checked)

- `/demo` sends a new visitor to the welcome screen at `/?demo` and a returning visitor straight to `/dashboard` (`demo-sign-in.server.ts`). So "new visitor" needs no new storage: only the welcome screen's Get Started can start the tour.
- Get Started links to `/dashboard` with `state.openAddProject`, which the dashboard turns into an open Add project form and then clears from history (`dashboard.tsx`, the `isAddProjectDue` block), so a reload does not repeat it.
- A new visitor has no saved presentation, so gets the floating window (`presentation.ts`), a modal `<dialog>` opened with `showModal`. While it is open, everything outside it, the app menu among them, is inert and under the dialog's own dimmed backdrop. driver.js 1.10.2 handles this: when the highlighted element is inside an open dialog, it puts its bubble in a top-layer layer inside that dialog, so the bubble shows and can be clicked (checked in the package's source). Its own dimmed overlay stays in `document.body`, under the dialog, so while the window is open the dimming is the window's backdrop.
- E switches between the floating window and in place, and is listed in the dashboard's keyboard shortcuts panel. The closing step's wording can say that exactly.
- A new project's form has title, notes, assignee (radio buttons named `assignee`, the people after Unassigned), due date and a "Tasks" box ("Add tasks, one per line"), whose lines become the project's tasks when Create saves it (`NewProjectTasks` in `project-form.tsx`). Create closes the form once saved (`createOpenProject` ends with `setOpen(null)`), so the tour then opens the new project's bar. Images and appointments appear only once the project exists.
- An opened account project is read-only until its latest copy has loaded. While it loads, the task list's Enter does nothing to the tasks but still clears the box (`changeOpenTasks` returns early; `addEntries` takes that as success), so a task added then is lost. The tour must wait for the load. The box adds every line on Enter in one save, and ignores another Enter until that save has finished.
- Appointments: the demo account has stored Calendar access (AD #138 stage 6), so its projects' appointments go loading -> ready with no Google page. Ready shows either the list or "No appointments yet.", and only then the "Add appointment" button. Opening the form first asks the server whether Calendar is ready. The form defaults the start to the next whole hour; Save is disabled while saving; a successful add closes the form and reloads the list. Failure states shown: `unavailable` ("Appointments cannot be shown right now."), `needs-grant` (the Connect button; not expected for the demo account), a message when the form cannot be opened, and a message in the form after a failed add.
- Delete for good: the server's permanent delete only removes a project already in the Bin (`deleted_at is not null`). Restart therefore bins then deletes permanently, two existing client calls (`binAccountProject`, `deleteAccountProjectPermanently`). No server or SQL change.
- Bin period: 2 days (`binPeriodMs`), which `delete-project.ts` already turns into words. Bars show the newest image as a thumbnail, so the seeded projects' images show on the projects page already; C1's check confirms it.
- The repository is public, so the closing step can link to it and its issues.

## Library (decision 21)

**driver.js**, pinned at exactly `1.10.2` (18 October 2026). MIT, no dependencies, framework-free: the tour calls it from one React hook. It gives the dimmed page with a cut-out round one element, the bubble with title, text, Next, Back and close, a step counter, keyboard control, and hooks to disable buttons and change the bubble's text during a step (`onPopoverRender`, `refresh`, `setConfig`). `disableActiveInteraction` stops clicks on the highlighted area. Skip is a button added in `onPopoverRender`.

Its defaults need two changes for "the page is locked" (checked in 1.10.2's source): a click on the dimmed page closes the tour by default (`overlayClickBehavior: "close"`), so the tour sets it to `"none"`; and Esc and the arrow keys close the tour or move between steps (`allowKeyboardControl`), so the tour turns keyboard control off while it acts.

## How it works

### Entering the tour

- **Automatic start:** on the welcome screen, when the address is a demo arrival (`?demo`), Get Started passes `state.startTour` instead of `state.openAddProject`. The dashboard reads it the same way as `openAddProject` (after the crossfade) and clears it, so a reload or Back never starts the tour again. The tour starts once the account's projects and people have loaded. Nothing is kept in the browser. A returning visitor never sees the welcome screen, so never gets the tour. Get Started without `?demo` (Robin's own account) is unchanged.
- **Restart:** a "Restart tour" entry at the foot of the app menu, shown for the demo account only (the account's email, as `account-control.tsx` already checks). From any screen it lets the screen save, then goes to `/dashboard` with `state.restartTour`. The dashboard finds every project in the account's list with the tour's fixed title, bins and then deletes each for good, takes it off the list, and starts the tour from step 1. The Bin count is not refreshed in between, so the menu never shows it rise and fall. Seeded projects are not touched. The deleted project's appointment stays in Google Calendar (decisions 6 and 20). The menu is inert while a project's window is open, so Restart is only reached with no project open.
- **Presentation:** the tour does not change it (decision 26). It is planned and checked with the floating window, which a new visitor has.

### Steps

One list holds the steps in order, each with an id, a short name (for AD #140's "step 3 of 6 (Calendar)"), the area to highlight, whether the area is in the project's window, the bubble's title and text, and an optional action that runs once per tour run when the step is first reached. Back shows an earlier step's highlight and text and never re-runs or undoes an action (decision 7). Moving from a window step to one that is not, forward or back, the tour closes the window with its Close button and waits for it to go; the project stays in the list. Going to a window step whose action has already run while the window is closed shows that step's text with no highlight and does not reopen the window (decision 27).

1. **Projects** - highlights the projects list with the two seeded projects and their images.
2. **Your project** (window) - highlights the project's window. Action: press Add project, wait for the window, type the title, notes and first task character by character (the task into the form's Tasks box), choose the first person in the list as assignee, press Create, wait for the window to close (Create saved) and for the new project's bar, press the bar, wait for the project to finish loading, put the two more tasks in its task box as two lines and press Enter once, and wait for the box to clear, which it does only once the save has succeeded (decision 29). The list shows the tasks before the save ends, so it is not the signal.
3. **Calendar** (window) - highlights the appointments section. Action: if the window is closed (the visitor went Back to Projects and on again), open the tour project's bar and wait for it to load; then wait for the section to be ready, press Add appointment, wait for the form, fill the title and notes at once (start left at the next whole hour), press Save, and wait for the outcome. While waiting, the bubble says "Adding to Google Calendar..."; when the appointment shows in the list, it says the appointment is in the demo account's Google Calendar.
4. **People** - highlights the People menu entry; does not open the page (decision 11). The window is closed on the way here.
5. **Bin** - highlights the Bin menu entry; explains that a deleted project stays there for 2 days and can be restored.
6. **Explore** - no highlight, centred bubble: explore freely; the two starting projects have images and you can add your own; press E to switch between opening projects in a window and in place; links to the GitHub repository and its tickets; this is a demo account, so changes are not guaranteed to be kept.

Draft wording, for Robin to edit in C2 (warm, like the seed): title "Bake for the street party"; notes "Something sweet for Saturday."; typed task "Buy flour and butter"; added tasks "Bake two trays of scones", "Pack them in the tin".

### How the typing reaches the form (decision 22)

Through the real fields and buttons, as a person would. A small typing helper sets each character with the field's native value setter (`HTMLInputElement.prototype` or `HTMLTextAreaElement.prototype`), not a plain assignment, which React's value tracker would swallow, and then fires a bubbling `input` event, so React sees a normal change. Enter is a dispatched `keydown`. Buttons and radio buttons are pressed with `click()`, which works under driver.js's lock. The elements are found by what already names them: the projects list (`aria-label="Projects"`), the Add project button, the window (`.project-window`), the fields' names, the assignee radio buttons, the Tasks box and task box ("Add tasks, one per line"), the Create and Close buttons, the project's bar (`data-project-id`), the appointments section (`aria-label="Appointments"`) and its Add appointment button, the appointment form (`aria-label="New appointment"`) and the menu links' addresses. Nothing in the form, task list or appointment form changes, and the tour goes through exactly the code a visitor uses.

Between actions the tour waits for the page with one helper that resolves when a condition on the page holds (watched with a `MutationObserver`), with no timeout: the window open or closed, the new bar shown, the project no longer read-only, the task box cleared, the appointments section ready, the form open, the outcome of Save.

### While the tour acts

- Whenever the tour is acting (typing, creating the project, adding the tasks, saving the appointment), the bubble's Next, Back and "Skip tour" are unavailable and keyboard control is off; they return when the action ends (decision 28). Nothing is stopped part-way.
- The app's own keys are not guarded: a visitor pressing E or Esc mid-tour is not a normal path.

### Google Calendar failure

Loading, and a ready section with no appointments, are normal: the tour waits through loading and goes on from "No appointments yet.". One rule for every failure: if the section settles on anything but ready (not reachable, or the Connect button), or opening the form or saving it gives a message, the tour closes the appointment form if it is open (Cancel), the bubble says "Google Calendar could not be reached just now, so the appointment was not added. You can add one yourself after the tour.", and Next is available again. No retry. Waiting is open-ended, as the app's own saving is.

### Changed and not changed

Changed: the welcome screen (Get Started's state on a demo arrival), the dashboard (reading the start and Restart, running the tour hook, Restart's deletion), the app menu (Restart tour), and new tour files. No SQL, no server change, no change to the seed, `/demo`, the project form, task list or appointment form. Tests: the step list (order, names, count), the typing helper (characters arrive one at a time with fake timers, and a controlled React field's state, not only its DOM value, ends with the typed text), Get Started's state on a demo arrival and not otherwise, Restart deleting only fixed-title projects, the menu entry only in the demo account.

## Child tickets (sub-issues of #139)

Each is a thin path through the menu, the dashboard and the tour library, shown on its own in the browser by Robin before the next starts (decision 4). Each has its own branch, PR and review (decision 2). #138 Demo Entry And Seed, which they rely on, is merged.

**C1 Demo Tour Frame** - builds the tour itself.
- Adds driver.js; the step list; the automatic start from Get Started on a demo arrival, once the projects and people have loaded; the lock; Next, Back and "Skip tour", with driver.js's close (×) button hidden (decision 31). Steps: Projects, People, Bin, Explore (4 of the final 6).
- Relies on: `/demo` and the welcome screen's demo marker (checked), the seeded projects with images (checked in the code; to see in the browser).
- Blocked by: nothing open.
- Demo: a new visitor at `/demo` presses Get Started and sees four steps over the projects page with the seeded projects and their images; Back, Next and "Skip tour" work.
- Can fail: a click on the dimmed page ends the tour; Get Started in Robin's own account no longer opens Add project.

**C2 Tour Creates A Project** - the "Your project" step.
- The typing helper and waiting helper; the step's action; the buttons unavailable while it acts; closing the window on the way to People and Back to the step without a highlight.
- Relies on: C1's step list and lock; existing create, open and task saving.
- Blocked by: C1.
- Demo: the new project is typed in character by character in its window, created, opened, and has three tasks; Back to step 1 and Next again does not add a second project.
- Can fail: a task is missing after the tour; Skip is available while the tour is acting.

**C3 Tour Appointment And Restart** - the "Calendar" step and Restart (moved from C2 at Robin's decision on 22 November, to keep C2 under the session size).
- The step's action and "Adding to Google Calendar..." wait; the failure rule; the window now closes after this step instead of after Your project; "Restart tour" in the menu for the demo account.
- Relies on: C2's open tour project and window handling; existing bin and permanent delete; the demo account's stored Calendar access (AD #138 stage 6, in production per PR #157).
- Blocked by: C2.
- Demo: in a private window not signed in to Google, the tour adds an appointment, which shows in the project and in the demo account's Google Calendar; Restart tour deletes the tour's project for good (not in the Bin) and runs the tour again, creating a new one.
- Can fail: a seeded project edited before Restart loses its edits; the tour treats "No appointments yet." as a failure; with Calendar access unreachable (for example, locally with no stored access), the bubble does not say the appointment was not added, or Next does not continue the tour.

**AD #140 Demo Visit Tracking** is blocked by **C1 Demo Tour Frame**, which builds the tour, its step list and its start, finish and skip (decision 24). The step count reaches 6 only after C3; since names and numbers come from the one list, #140 works whichever children are merged.

## Check against prototype-scope.md

- Covered only on a normal path: one visitor, one tab, desktop, the seeded data, the floating window. Not planned: two tabs, the in-place presentation during the tour, a visitor who renamed the tour project before Restart (it is left), a Google call that never answers, a reload mid-tour (the tour just does not resume, which decision 5 wants), the visitor's own keys during the tour, an account with no people, mobile layout, accessibility of the bubble beyond what driver.js gives.
- Nothing is stored in the browser for the tour (decision 13).
- No database migration, no data lost on a failed save (the tour uses the app's own saves, and waits for the project to load before adding tasks), no time zone handling beyond the appointment form's own local next hour and the browser's time zone, which it already sends (the friend in Switzerland gets a Swiss time).
- Cost and quotas: one Google Calendar insert per tour run; no images added, so no storage quota use.
- Removed as hardening: retrying a failed appointment, timeouts on waits, guarding the tour against the visitor's own keys, a fallback for an account with no people.

## Plan reviews

Both read-only, with the same prompt, on 21 November 2026.

**Claude Code review.** Findings and fixes:
1. No plan for waiting between actions; a task added while the project loads is lost silently. Fixed: the waiting helper and the waits in steps 2 and 3, and the start waits for projects and people.
2. driver.js's defaults end the tour on a click on the dimmed page, and Esc and arrow keys still act while buttons are disabled. Fixed: `overlayClickBehavior: "none"` and keyboard control off while acting.
3. The claim that a modal dialog makes driver.js's bubble unclickable was wrong for 1.10.2. Resolved by decision 26.
4. Hardening: E and Esc guards, the no-people fallback, C1's checks of a returning visitor and a reload mid-tour. Removed; C1's checks replaced.
5. `data-tour` attributes contradicted "nothing in the form changes". Fixed: existing labels and names are used.
6. Restart should take the project off the list and not refresh the Bin count in between. Fixed. The fade-only fallback is moot after decision 29.

**Codex review.** Findings and fixes:
1. Calendar failure detection counted loading and "No appointments yet." as failure. Fixed in the failure rule.
2. Skip and close were disabled beyond the ticket's "while typing". Resolved by decision 28, which widens it to whenever the tour acts.
3. Plain value assignment is swallowed by React's value tracker. Fixed: native setter, and a test of React state.
4. Task additions must wait for each save. Fixed: one Enter for both tasks (decision 29), then a wait for them in the list.
5. The modal-library claim. Resolved by decision 26.
Also noted: decisions 17-19 do not exist. Recorded at the top of this plan.

**Codex review, round 2** (verification, after the fixes above and decisions 26-29). Findings and fixes:
1. Back from Your project to Projects left the list under the modal window. Fixed: the window closes on any move from a window step to one that is not, and the Calendar action reopens the tour project if the window is closed.
2. Tasks show in the list before their save ends, so the buttons could return mid-save. Fixed: the tour waits for the task box to clear, and for the window to close after Create.
Codex could not fetch driver.js 1.10.2's source; the Claude Code review checked it in the published package. This is the second and last round allowed; nothing is left open.

## Robin's decisions in the planning session (numbered on from the ticket's 1-20)

21. Add driver.js, pinned at exactly 1.10.2.
22. The tour types through the real fields and presses the real buttons.
23. (Reversed by 26.) The tour switches the visitor to in place.
24. AD #140 Demo Visit Tracking is blocked by C1 Demo Tour Frame.
25. (Reversed by 29.) The two more tasks shown with a fade and wipe, one by one.
26. The tour uses the floating window and does not switch to in place. Step 2 highlights the project's window; the tour closes it after the Calendar step.
27. Back from People to Calendar shows Calendar's text with no highlight and does not reopen the window.
28. The bubble's buttons are unavailable whenever the tour is acting, not only while it types.
29. The fade and wipe is cut: both extra tasks go in as two lines with one Enter.
