# AD #172 Dark Mode - plan

Branch `172-Dark-Mode`, worktree `C:\dev\Abodeo-172`. One commit per stage.

## Stage 1: shared colours, light unchanged

Every colour the app uses comes from `:root` in `app.css`, with no visible change.

### What is there today (investigation)

- `app.css` has 13 shared colours and about 60 literal ones outside them: borders, shadows,
  dialog backdrops, the date icon, thumbnails, key caps, messages, viewer arrows.
- TypeScript: the month strips (`due-date.ts`), the lifted task's background and shadow
  (`task-list.tsx`), the panels' borders and backgrounds in `tuning-panel.tsx` and
  `fade-tuning-panel.tsx`.
- driver.js brings its own colours for the tour's bubble, buttons, arrow and dimming.
- Dark devices already get a dark page outside the welcome screen and the app's screens (the
  error page only), through `prefers-color-scheme` on `body`. That stays as it is in this stage.
- Everything else is light because `.app-layout` sets `color-scheme: light` and both screens
  set the cream background.

### Changes

- New names in `:root`, one per purpose. No shades merged: a name is shared only by uses that
  have the same value and purpose today. `--page` and `--page-ink` hold the body's colours, and
  the existing dark media query overrides those two instead of restating rules.
- Shadows and backdrops: the colour is the shared value, the offsets stay where they are.
- Month strips: `--month-1` to `--month-12` in `:root`, replacing the array in `due-date.ts`;
  `due-date-icon.tsx` points at them. The dashboard test follows.
- The lifted task's keyframe uses the shared values. Check in a browser that
  `Element.animate` resolves them.
- driver.js: rules under `.tour-popover` set its colours from shared values equal to its own,
  including the hover and arrow. The dimming's colour is passed to driver.js as a shared value
  if it accepts one, checked in a browser.
- The tuning panels' borders and backgrounds. The fade panel's chart keeps its own colours: it is
  a development-only drawing on its own white ground.

Not changed: mask gradients (opacity, not colour), the white ground that `thumbnail.ts` draws
under a transparent photo (saved bytes, not the screen), and `public/privacy.html`, which does
not load `app.css` and is in stage 3.

### Validation

- Build, typecheck, lint, tests.
- A script in the scratchpad resolves every `var()` in the old and new `app.css` and compares
  every declaration; only the added tour rules may differ. It proves the light values are equal.
- Headless Chrome, before and after, light and dark device: screenshots of each screen that the
  app can reach without Google, compared pixel by pixel. Tour bubble and a dragged task's
  keyframe by computed style.

Plan review skipped: the change is mechanical, with a check that covers all of it.

## Found for later stages

- Requirement 11 (contrast) conflicts with requirement 9 (light unchanged) where today's light
  colours are below 4.5:1: see the figures recorded on the ticket. Needs Robin before stage 2.
- Pull request 171 (AD #141 Demo Activity Page) adds styles to `app.css`. Whichever merges
  second brings any colours it adds into the shared set.
