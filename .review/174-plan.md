# AD #174 Back Arrow Points Right On iPhone - plan

Branch `174-Back-Arrow-Points-Right-On-iPhone`. One commit, one file: `app/tour/tour.ts`.

- `keyCap` draws one right-pointing arrow and mirrors it for Back with a `transform` attribute on
  the outer `<svg>`, which WebKit appears to ignore. Move it to the `<path>` inside, as
  `matrix(-1 0 0 1 16 0)`, which mirrors about the middle of the 16-wide viewBox, as the app's
  circled arrow icons do. Next's path has no transform, as today.
- No unit test: it could only repeat the markup, as jsdom does not draw.
- No Codex plan review: a one-line change.

## Checks

- Build, typecheck, lint and tests.
- Chrome on a computer: both key caps identical, pixel for pixel, before and after, in the tour
  drawn by the dev server.
- A real iPhone, by Robin. Chrome does not use WebKit, so it cannot show the fault or the fix.
