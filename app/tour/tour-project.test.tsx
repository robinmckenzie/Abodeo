import { cleanup, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { describeDueDate } from "../projects/due-date";
import { ProjectForm } from "../projects/project-form";
import { newProjectFields, type ProjectFields } from "../projects/projects";
import { tourPace } from "./tour-page";
import {
  chooseTourDueDate,
  findTourDueDate,
  foldTourCalendar,
  unfoldTourCalendar,
} from "./tour-project";

const { settling } = tourPace;

function Window({ isNarrow }: { isNarrow: boolean }) {
  const [values, setValues] = useState<ProjectFields>(newProjectFields);
  return (
    <div className="project-window">
      <ProjectForm
        values={values}
        isNew
        isNarrow={isNarrow}
        people={[]}
        message={null}
        getFocusField={() => "title"}
        onChange={(changes) => setValues((now) => ({ ...now, ...changes }))}
        onFieldFocus={vi.fn()}
        onFieldBlur={vi.fn()}
        onCreate={vi.fn()}
        onClose={vi.fn()}
      />
    </div>
  );
}

const isCalendarShown = () =>
  document.querySelector(".due-date-picker")!.closest("[inert]") === null;
const isDayMarked = () =>
  document
    .querySelector(`[aria-label="${describeDueDate(findTourDueDate())}"]`)
    ?.getAttribute("aria-pressed") === "true";

const choose = () => {
  // The calendar is shown before the step is.
  const show = vi.fn(() => expect(isCalendarShown()).toBe(true));
  return chooseTourDueDate({ show, signal: new AbortController().signal });
};

describe("the tour's Due date step", () => {
  beforeEach(() => {
    tourPace.settling = 0;
  });

  afterEach(() => {
    cleanup();
    tourPace.settling = settling;
  });

  // With React's own timing, not that of act, as in the running app.
  it.each([true, false])(
    "leaves the calendar open with the day marked (narrow: %s)",
    async (isNarrow) => {
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
      try {
        render(<Window isNarrow={isNarrow} />);
        await choose();
        await waitFor(() => expect(isDayMarked()).toBe(true));
        expect(isCalendarShown()).toBe(true);
        // Again, as after Back and Next, with the day chosen already.
        await choose();
        expect(isCalendarShown()).toBe(true);
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it("folds and unfolds the calendar for a step shown again", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    try {
      const { signal } = new AbortController();
      render(<Window isNarrow />);
      await unfoldTourCalendar(signal);
      expect(isCalendarShown()).toBe(true);
      await foldTourCalendar(signal);
      expect(isCalendarShown()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
