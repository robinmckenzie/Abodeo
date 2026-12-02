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

## Stage 2: dark appearance with the control

Every shared colour gets a dark value, and the person can choose light, dark or their device's.

### Approach

- Each shared colour that differs becomes `light-dark(<today's value>, <dark value>)` in `:root`, so
  both values sit in one place and the browser follows the device's setting by itself, including a
  change while the app is open, with no script. It reads `color-scheme`, which also turns the
  browser's own controls and scroll bars dark.
- `:root` keeps `color-scheme: light dark`. A choice is an attribute on `html`,
  `data-appearance="light"` or `"dark"`, which sets `color-scheme` to that alone. No attribute means
  same as my device.
- The places that make the app light today go: `.app-layout`'s `color-scheme: light`, and the
  error page's media query (its two colours become `light-dark()` too).
- `app/appearance.ts`: the saved choice (local storage `abodeo-appearance`, absent for same as my
  device), the head script that sets the attribute before the first paint (as `hasProjectsScript`
  does), and the hook the control uses.
- `app/appearance-control.tsx`: "Appearance", with Light, Dark and Device buttons, under the menu's
  links in `AppMenu`, so it is on every screen with the menu and nowhere else (decision 4). Buttons,
  not radio inputs in labels, so that the demo records one click and not two.

### Dark colours

- Start from the palette used for decision 8: warm near-black page, slightly lighter cards.
- Month strips and their white lettering keep one value (decision 8).
- Shadows and the dimming behind dialogs: black and stronger, so that they show.
- The photo viewer's box has no colour of its own today (the browser's white). It gets shared
  values equal to that, with dark ones.
- Found while testing: placeholder text, the caption box and the account panel also get shared
  values. Placeholders and the caption box had the browser's own colours (3.9 and 2.4 in dark), and
  the panel was the colour of the page. Light values equal today's; placeholders are set in dark only (changed after the
  implementation review).
- Text meets requirement 11: checked by a script that measures every piece of text on each screen
  against what is behind it, including hover and error states by their shared values.
- The development-only panels are readable; their charts keep their white ground.

### Not in this stage

The logo, the Get Started image, the privacy page and the welcome fade (stage 3). Until then the
logo shows its cream block on dark.

### Validation

- Build, typecheck, lint, tests. Tests for the saved choice, the head script and the control.
- The built CSS as well as the dev server's, because the build rewrites `light-dark()`.
- Headless Chrome: light screenshots against the stage 1 baseline, the same but for the control;
  dark screenshots of every screen looked at; choose, reload and a new session; a device change
  while open; the first frame after a load with a choice against the device's setting; the tour's
  bubble and a dragged task's keyframe.

Plan review skipped: no saved project data, server or API changes; the risk is in how it looks,
which Robin judges.

## Stage 3: logo, images and the demo

Decision 9 (Robin): dark artwork for the logo. Light keeps today's JPEG.

### Approach

- `app/images/abodeo-home-logo-dark.webp`, the same 997 x 868: the JPEG's picture with the cream
  around it transparent, off-white lettering, a lighter green tagline. Made by a script (not
  committed, in `.review/172-screenshots/stage3`), with a smooth edge and no cream fringe.
- `app/logo.tsx`: both images, one shown. Used by the welcome screen and the layout. Two images, so
  that the dark one is already loaded when the person switches and the logo does not blank.
  They are the same size, so nothing moves.
- Which shows: `color-scheme` cannot switch an image, so `app.css` has `--in-light` and `--in-dark`
  (`block` or `none`), set by the device's media query and by `data-appearance`.
- Get Started: the file has a white rim. In dark only, a clip trims it.
- Privacy page: `light-dark()` for its two colours, and the head script from `appearance.ts`, copied
  as the page is static. A test fails if the two differ. Light unchanged.
- The welcome fade needs no change if both screens have the same background: to be measured.
- The demo follows the same rules (decision 5), so there is nothing to build: to be checked.

### Validation

- Build, typecheck, lint, tests.
- Built app in Chrome: the welcome screen, Projects, the privacy page and the demo arrival in both
  appearances, by device and by choice, and switching while open; the fade to Projects sampled
  frame by frame on the background, in both; light compared with `main`.
- The dark screens stage 2 only measured are looked at (see the handover comment).

Plan review skipped: presentation only, which Robin judges.

## Change during testing: fade between appearances

Robin asked for it on PR 186.

- `chooseAppearance` saves the choice at once, then marks the root inside a view transition, so the
  whole page cross-fades. Without the feature it switches at once, as before.
- The screen fade (AD #18) uses the same root snapshots at 1 second with unequal curves, which would
  dip halfway. A class on the root, only during this fade, sets 0.25 seconds and one curve for both.
- Reduced motion: the existing rule removes the animation, so it switches at once.
- A device change while open stays instant: the browser gives no chance to take the old picture.
- Validation: build, typecheck, lint, tests; built app in Chrome, frames of the fade on Projects,
  People and Bin, two quick presses, reduced motion, and the screen fade as before.

Then, in tweak mode, Robin replaced the fade with a soft-edged wipe. The old picture stays still and the
new one, on top, is uncovered by a moving mask over 0.5 seconds: dark from left to right, light from
right to left, by two more variables beside `--in-light`. The rest is as above, with the class and
names saying wipe.

## Found for later stages

- Requirement 11 (contrast) conflicts with requirement 9 (light unchanged) where today's light
  colours are below 4.5:1: see the figures recorded on the ticket. Needs Robin before stage 2.
- Pull request 171 (AD #141 Demo Activity Page) adds styles to `app.css`. Whichever merges
  second brings any colours it adds into the shared set.
