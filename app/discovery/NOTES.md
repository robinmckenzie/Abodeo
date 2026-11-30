# Discovery tutorial prototype - working notes

Throwaway prototype, for whichever session works on this next. Update the Status section at each checkpoint.

## What Robin asked for (30 November 2026, word for word)

> I'd like to try an experiment as a prototype. This means it just has to give an impression of how it looks and feels, without necessarily having to have full functionality. You don't have to worry about any particular technical things. I just want to get a feel for how this might look.
>
> The idea I've had is to make a different style of tour that is more like the discovery tutorials that you get when playing games. First of all, you just learn the basics of how to. In a game, you would learn how to move around. You would then learn how to pick up a basic object. You would learn how to jump, those kinds of things. I want to do the same kind of thing, but in the Abodeo app, and issue XP for when you do things.
>
> I want to give you complete free rein to go away and create a full prototype, a clickable demo, so that I can see whether this idea could work. Doing a new branch. Don't come back to ask me anything unless it's really important. Ask me the questions that you need up front, and then go away and produce it.

Later: Robin noticed the context getting high. Pause now and again to check whether a prompt for a new session is needed, and record everything in a Markdown file the next session can read (this file).

No questions were asked: free rein covered them. Assumptions told to Robin: built into the real app; own branch and worktree; signed out with practice data, touching no account or Google Calendar; the existing tour left alone.

## Where

- Worktree `C:\dev\Abodeo-discovery`, branch `Prototype-Discovery-Tutorial`, from `origin/main` at 5077a08. `npm ci` done, `.env.local` copied.
- Other sessions work in `C:\dev\Abodeo` and its other worktrees: do not touch those.
- Local only: commit, but no push and no pull request unless Robin asks. No tests, no polish for rare cases (throwaway).
- Run: `npm run dev` from PowerShell in `C:\dev\Abodeo-discovery` (upper-case `C:`), not on port 5173, then open `/discover`.

## Design

- Fog of war: Abodeo starts mostly hidden. Each skill is learned by doing the real action, and clears some fog (`data-known` tokens on `<html>`, styled in `discovery.css`).
- A dock at the bottom: the house (which grows with each level, towards the logo's house), level, XP bar, current quest, Show me, Journal, sound. Floating XP at the pointer, toasts, level-up banner, WebAudio chimes.
- Actions are detected by comparing the saved data every 100 ms, not by changing the app's components.
- Doing a skill before its hint shows earns +5 "Instinct". Show me, or 14 seconds, shows a beacon on the target.
- Chapters: Finding your feet (open, tick, close; 10 XP each), Handy work (add, rename, move; 20), Good company (assign, see People, add a person; 20), A place of your own (create 30, due date 20, finish the "Guests at noon" project 50).
- Levels at 0, 30, 90, 150, 250, 350 XP: An empty plot, Four walls, A roof overhead, A garden, Home, The villa. The last needs secrets.
- Eight secrets, 15 XP each, as ??? with clues in the Journal.
- Related ticket: AD #170 Living House (STUB), same house idea. Not changed.

## Safety

- `isDiscovering()` (a sessionStorage flag) switches to separate localStorage keys and forces signed out, so the real data, account hint and presentation choice are untouched, and no visit is reported.
- The HUD's container moves into the open project's dialog, as anything outside a modal dialog cannot be clicked.

## Build plan, with what was found out

Already written: `discovery-mode.ts` (flag, keys, head script) and the hooks in eight app files (see `git show`). The hooks import two files that do not exist yet, `routes/discover.tsx` and `discovery/discovery-hud.tsx` (exports `DiscoveryHud`), plus `discovery/discovery.css`, so the app does not run until they are made.

Files to write in `app/discovery/`:

- `discovery-quests.ts`: chapters, secrets, levels. Each quest: id, skill name, lead (says what, not how), xp, the event that learns it, `reveals` tokens, ordered beacon targets with a "how" line. The first target found on the page is pointed at.
- `discovery-world.ts`: a 100 ms snapshot (`loadProjects()`, `readStoredPeople()`, whether a form is open, path, the `abodeo-discovery-presentation` key) and a comparison that gives events. An id deleted and back again is an Undo. Two or more tasks added at once is an armful.
- `discovery-engine.ts`: store for `useSyncExternalStore`, progress kept in sessionStorage under `discoveryStateKey` (`known` and `mist` are read by the head script). `startDiscovery(fromChapter)` clears `abodeo-discovery-` localStorage keys, writes the seed, sets the flag, then `location.assign("/dashboard")`. On `/discover` the flag is not yet set, so the storage modules use the real keys: write the seed keys directly (`abodeo-discovery-project:<id>` with `serialiseProject`, `abodeo-discovery-people` with `serialisePeople`).
- `discovery-sound.ts`: WebAudio chimes (learned, secret, level, hint, page), with a mute.
- `discovery-house.tsx`: SVG house, parts appearing by level. Palette from the logo: navy #1d2b3f, greens #7cb034 and #2f7d32, sky #74b6ec, door #a9742f, cream walls.
- `discovery-hud.tsx`: dock, beacon, toasts, level-up banner, ending card (stats, house, Keep exploring, Start again, Leave), Journal (J key), and in the Journal's foot the prototype controls: jump to each chapter, restart, leave.
- `../routes/discover.tsx`: start page in mist, with Begin, and a small link to skip.

Quests, seeded with the project "Saturday morning" (Put the kettle on, Fix the squeaky gate, Make breakfast) and the people Priya and Sam:

| Chapter | id | Learned by | Reveals | Lead |
| --- | --- | --- | --- | --- |
| 1 | open | form opens | | There is something in the mist. Take a closer look. (beacon at once, no Instinct bonus) |
| 1 | tick | task ticked | | The kettle has just boiled. Say so. |
| 1 | close | form closes | | That will do for now. Find your way back out. |
| 2 | add | task added | add, keys | The plants look thirsty, but watering them is not on the list. |
| 2 | rename | task renamed | notes | A gate that squeaks? It is the door that squeaks. Put it right. |
| 2 | move | task reordered | move | Breakfast really ought to come first. |
| 3 | assign | project or task assigned | people | You are not alone here. Priya is good with squeaks. |
| 3 | people | path is /people | menu | Where do Priya and Sam come from? There must be more to this place. |
| 3 | person | person added | | Room for one more. Who helps around your home? |
| 4 | create | project created | create | Enough of other people's chores. What would you like to do here? |
| 4 | due | due date set | calendar | Someday is not a day. Decide when it should be done. |
| 4 | boss | every task of "Guests at noon" done | | Guests at noon! Three jobs have just landed. Finish them all. |

"Guests at noon" (Lay the table, Chill the lemonade, Open the front door) is created when that quest begins, with `createProject` then `refreshProjects`. A skill in the current chapter counts if done early, except boss. Next quest begins after about 1.1 s, or 2.6 s after a level-up.

Secrets (clue): close with Esc (a faster way out than the cross); add several tasks at once (why carry one thing at a time?); Undo a delete (not everything thrown away is gone); three ticks in 5 s (three in a row, and quickly); write notes (room for a few words); press E (one letter changes how doors open); clear a due date (a day chosen can be let go); click the logo (try the front door).

Selectors: form `.project-window` or `.project-bar.is-expanded`; bars `button[data-project-id]`; tasks `.task`, `.task .checkbox`, `.task-title`, `.task-title-input`, `.task-drag`, `.task-controls`, `.task-assignee`, open list `.task-assignee-list`; entry `.task-section .task-entry`; close `.project-form-close`, in place `.project-bar-collapse`; Create `[type="submit"]` in the form; `.add-project`; menu `.app-menu a[href="/people"]`; People's box `.people-quick-add input`; calendar `.due-date-picker`, `.due-date-days`, Clear `.due-date-clear`.

Fog, in CSS, by absence of a token from `data-known`:

- add: the opened project's `.task-entry`. move: `.task-drag`, `.task-controls` (hidden). people: `.task-assignee` (hidden) and `.assignee-list`. notes: notes label and box. menu: `.app-menu`. create: `.add-project`, `.project-form-delete`. calendar: `.due-date-picker`. keys: `.keyboard-shortcuts`.
- Always hidden in the prototype: `.account` (signed out), `.project-images`, `.project-appointments`, and the T and M rows of the shortcuts panel.
- Fog with `filter: blur() opacity() grayscale()` and `pointer-events: none`, not `opacity`: the `arrives-in-turn` animation, which fills both ways, overrides `opacity`.
- A fixed mist layer at the page's edges, its strength from `--mist` (1 to 0 by chapter).
- The dock needs room: `.project-window` is modal, centred, with `max-height: calc(100dvh - 3rem)`; cut it to about `100dvh - 10.5rem` and set its top margin. Shortcuts panel is fixed bottom left, 13.5rem wide, so centre the dock in the content area. During the move quest, force `.task-drag` visible (it otherwise shows on hover).
- HUD container: one `div`, moved with `moveBefore` where possible (else `appendChild`) between the body and the open dialog, `createPortal` into it. React removes the dialog on close, so watch for the container being detached and put it back. Use the Web Animations API for XP floats, as CSS animations restart on a move.
- Keyboard E, and J for the Journal, must be ignored while typing (`isTextField` in `app/keyboard.ts`).

## Status

30 November 2026, end of the second session (stopped at Robin's request, context 155k). About 80% done. Worktree clean, all committed locally.

- Every file in the build plan is written. `tsc` is clean after the last edits. ESLint was clean before the last HUD edit, and was not run again.
- Differences from the plan: toasts sit above the dock, not at the top right, where they covered the form's Close. Beacon tips sit beside a target in a form, not above, where they covered tasks. The mist also tints the project window. The scroll bar gutter is turned off. The dock has a fixed minimum height.
- Played in headless Chrome: start page, and quests open, tick, close, add and rename, with the Esc secret and the level-up, all learned and looking good. Those screenshots were before the changes in the line above, so none of those changes has been seen yet.
- Not yet played: learning move (the run reached that quest, then stopped on a quoting mistake in its script, since fixed and not re-run), assign, people, person, create, due, boss, the ending, the Journal, the other seven secrets, Show me on each, in-place presentation (E), jumping to a chapter, Start again, Leave, whether the real data is left alone, and the console errors.
- `play/run.mjs` drives all twelve quests with real mouse events: `node app/discovery/play/run.mjs <folder for screenshots>`. It expects the app on port 5190 and prints each step, then the console errors. It also writes fake `abodeo-project:real` and `abodeo-people` values and prints them at the end: both should say "untouched".
- The dev server was stopped. Run it from PowerShell: `npm run dev -- --port 5190`.

Next: re-run, look at the screenshots, fix, play what the script does not cover, then leave a dev server running and give Robin the `/discover` link.
