// A project's horizontal bar on the dashboard. In the in-place presentation,
// an opened project's bar expands to show the form instead.
import { useImperativeHandle, useLayoutEffect, useRef } from "react";

import { canAnimate } from "../ui/can-animate";
import { ArrowIcon } from "../ui/icons";
import { calculateBarScrollEnd, calculateBarTopLimit } from "./bar-scroll";
import { describeDueDate } from "./due-date";
import { DueDateIcon } from "./due-date-icon";
import { findAssigneeName, findSubtitle, type Person } from "./people";
import { PersonCircle } from "./person-circle";
import type { Project } from "./projects";
import { describeTaskCount } from "./tasks";

// Expanding starts at about the speed of a plain 0.3-second ease-out, then
// slows gradually to a gentle stop, on a stronger ease-out curve. Squashing
// back up speeds up as it goes.
const expandTiming = {
  duration: 500,
  easing: "cubic-bezier(0.33, 1, 0.68, 1)",
};
const squashTiming = { duration: 300, easing: "ease-in" };

// The space kept between an expanded bar and the window's edge when the
// page scrolls to show it.
const scrollMargin = 16;

// Keys that can scroll the page.
const scrollKeys = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

// The expanding curve, for scrolling alongside it.
function easeExpanding(t: number) {
  return 1 - (1 - t) ** 3;
}

export function ProjectBar({
  project,
  people,
  hasUnsavedChanges,
  isInert = false,
  thumbnailUrl,
  onOpen,
}: {
  project: Project;
  // Who the project can be assigned to, or null while the list is not
  // available, when no name is shown rather than a wrong one.
  people: readonly Person[] | null;
  hasUnsavedChanges: boolean;
  // The thumbnail of the project's newest image, if it has one (AD #48 Add
  // Images To Projects). Decoration: the bar's label does not mention it.
  thumbnailUrl?: string;
  // While a new project is being added in place, so that a click cannot
  // open another project and lose what was typed.
  isInert?: boolean;
  // Given the bar's height, so that an expanded bar can grow from it.
  onOpen: (barHeight: number) => void;
}) {
  const assigneeName = people ? findAssigneeName(people, project.assignee) : "";
  const assigneeJobTitle = people
    ? findSubtitle(
        people.find(({ id }) => id === project.assignee) ?? {
          id: "",
          name: "",
        },
      )
    : undefined;
  const taskCount = describeTaskCount(project.tasks);
  // Screen readers hear the title first, and not the notes preview, whose
  // notes they read once the project is opened.
  const label = [
    project.title,
    assigneeName,
    assigneeJobTitle,
    project.dueDate && `due ${describeDueDate(project.dueDate)}`,
    taskCount,
    hasUnsavedChanges && "last changes not saved",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li className="project-bar" inert={isInert}>
      <button
        type="button"
        data-project-id={project.id}
        aria-label={label}
        onClick={(event) => onOpen(event.currentTarget.offsetHeight)}
      >
        <span className="project-bar-side">
          <span className="project-bar-assignee">
            {people && (
              <PersonCircle people={people} id={project.assignee} isSmall />
            )}
            <span className="project-bar-name">
              {assigneeName}
              {assigneeJobTitle && (
                <span className="project-bar-job-title">
                  {assigneeJobTitle}
                </span>
              )}
            </span>
          </span>
          {project.dueDate && <DueDateIcon dueDate={project.dueDate} />}
        </span>
        <span className="project-bar-text">
          <span className="project-bar-title">{project.title}</span>
          {project.notes.trim() && (
            <span className="project-bar-notes">{project.notes}</span>
          )}
          {taskCount && <span className="project-bar-tasks">{taskCount}</span>}
        </span>
        {hasUnsavedChanges && (
          <span className="project-bar-unsaved">Last changes not saved</span>
        )}
        {thumbnailUrl && (
          <img className="project-bar-thumbnail" src={thumbnailUrl} alt="" />
        )}
      </button>
    </li>
  );
}

// Expands from the collapsed bar's height to show the form, and is closed
// by squashing back to that height, with an upward arrow at the bottom
// centre or Esc, rather than the form's close button. The arrow is the
// assignee icon's, turned to point up, without its circle. The squash is
// also offered through ref, for the form's own closing, such as by Esc.
// With reduce motion, neither is animated. While animating, the bar clips
// its content with overflow: clip rather than hidden, which cannot scroll,
// so focusing the title as the bar opens does not scroll the heading out
// of sight. A bar marked as closing, because another project was opened,
// squashes straight away, and cannot be used while it does. A new project's
// bar has no arrow, as Cancel closes it. It is added at the end of the
// list, so the page scrolls towards its end as the bar expands, to show it.
// An opened project's bar that would reach below the window likewise
// scrolls the page just far enough to show its foot. Neither scrolls so far
// that the bar's top goes out of sight.
export type ExpandedProjectBarHandle = { squash: () => void };

export function ExpandedProjectBar({
  ref,
  barHeight,
  isClosing = false,
  hasCollapseButton = true,
  scrollsToPageEnd = false,
  onCollapse,
  children,
}: {
  ref?: React.Ref<ExpandedProjectBarHandle>;
  // The collapsed bar's height, or 0 for a new project, which has none.
  barHeight: number;
  isClosing?: boolean;
  hasCollapseButton?: boolean;
  scrollsToPageEnd?: boolean;
  onCollapse: () => void;
  children: React.ReactNode;
}) {
  const barRef = useRef<HTMLLIElement>(null);
  const isSquashingRef = useRef(false);
  const isMountedRef = useRef(false);
  // The latest, as a bar squashing when another project opens changes from
  // closing its project to finishing its own closing.
  const onCollapseRef = useRef(onCollapse);

  useLayoutEffect(() => {
    onCollapseRef.current = onCollapse;
  });

  useLayoutEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Runs before the bar starts expanding, so it measures the bar at its
  // full height.
  useLayoutEffect(() => {
    const page = document.scrollingElement;
    const bar = barRef.current;
    if (!page || !bar) return;
    const start = page.scrollTop;
    const startHeight = bar.offsetHeight;
    // The bar's full height now, which can be more than at the start if its
    // contents (such as the images) arrive while it opens. The bar's own
    // height is the animated one, so its contents' height is read instead.
    const findHeight = () =>
      Math.max(
        startHeight,
        bar.scrollHeight + bar.offsetHeight - bar.clientHeight,
      );
    // Found again as the bar grows, as the page's end moves with it, and
    // the bar itself moves up if a project above it squashes closed. Down
    // only as far as needed to show the bar, but up if its top would
    // otherwise be out of sight.
    // A sticky title covers the top of the window, so the bar's top is kept
    // below it.
    const stickyOffset =
      Number.parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingTop,
      ) || 0;
    const findBarTop = () => bar.getBoundingClientRect().top + page.scrollTop;
    const findTopEnd = () =>
      calculateBarTopLimit({
        barTop: findBarTop(),
        stickyOffset,
        margin: scrollMargin,
      });
    const findEnd = () =>
      calculateBarScrollEnd({
        start,
        barTop: findBarTop(),
        height: findHeight(),
        viewportHeight: page.clientHeight,
        pageEnd: page.scrollHeight - page.clientHeight,
        scrollsToPageEnd,
        stickyOffset,
        margin: scrollMargin,
      });
    if (!canAnimate(bar)) {
      page.scrollTop = findEnd();
      // Again once a project above, closed at once, has gone.
      const frame = requestAnimationFrame(() => {
        page.scrollTop = findEnd();
      });
      return () => cancelAnimationFrame(frame);
    }
    // Follows the bar as it grows, arriving with it, and keeping its top in
    // sight on the way. A bar that stays in sight leaves the page alone,
    // and scrolling by hand, by keyboard or a click, stops the following.
    const startTime = performance.now();
    let frame = 0;
    let isScrolling = false;
    const follow = () => {
      const t = Math.min(
        (performance.now() - startTime) / expandTiming.duration,
        1,
      );
      const end = findEnd();
      isScrolling ||= end !== start;
      if (isScrolling) {
        page.scrollTop = Math.min(
          start + (end - start) * easeExpanding(t),
          findTopEnd(),
        );
      }
      if (t < 1) frame = requestAnimationFrame(follow);
      else watch();
    };
    // Once open, a few seconds more: contents that arrive late, such as the
    // appointments, make the bar taller, and its foot is kept in sight too,
    // by scrolling down only.
    let observer: ResizeObserver | undefined;
    let timer = 0;
    const watch = () => {
      if (typeof ResizeObserver === "undefined") return stop();
      observer = new ResizeObserver(() => {
        const target = Math.min(findEnd(), findTopEnd());
        if (target > page.scrollTop) page.scrollTop = target;
      });
      observer.observe(bar);
      timer = window.setTimeout(stop, 4000);
    };
    const byHand = ["wheel", "touchmove", "mousedown"];
    const stop = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      clearTimeout(timer);
      byHand.forEach((type) => window.removeEventListener(type, stop));
      window.removeEventListener("keydown", stopOnScrollKey);
    };
    const stopOnScrollKey = (event: KeyboardEvent) => {
      if (scrollKeys.has(event.key)) stop();
    };
    byHand.forEach((type) =>
      window.addEventListener(type, stop, { passive: true }),
    );
    window.addEventListener("keydown", stopOnScrollKey);
    follow();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar || !canAnimate(bar)) return;
    const height = bar.offsetHeight;
    // Where the open bar is wider than the list, it grows sideways too.
    const width = bar.offsetWidth;
    const expanding = bar.animate(
      [
        {
          height: `${barHeight}px`,
          width: `${findListWidth(bar, width)}px`,
          overflow: "clip",
        },
        { height: `${height}px`, width: `${width}px`, overflow: "clip" },
      ],
      expandTiming,
    );
    // Cancelled if the effect is undone, as React does once in development,
    // so that running again measures the full height rather than the
    // animation's starting one.
    return () => expanding.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const squash = () => {
    const bar = barRef.current;
    if (isSquashingRef.current) return;
    if (!bar || !canAnimate(bar)) {
      onCollapseRef.current();
      return;
    }
    isSquashingRef.current = true;
    bar
      .animate(
        [
          {
            height: `${bar.offsetHeight}px`,
            width: `${bar.offsetWidth}px`,
            overflow: "clip",
          },
          {
            height: `${barHeight}px`,
            width: `${findListWidth(bar, bar.offsetWidth)}px`,
            overflow: "clip",
          },
        ],
        { ...squashTiming, fill: "forwards" },
      )
      // Closes only if this bar is still shown.
      .finished.then(
        () => {
          if (isMountedRef.current) onCollapseRef.current();
        },
        () => {},
      );
  };

  useImperativeHandle(ref, () => ({ squash }));

  useLayoutEffect(() => {
    if (isClosing) squash();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClosing]);

  return (
    <li
      ref={barRef}
      className="project-bar is-expanded"
      inert={isClosing}
      // Esc from the arrow; the form handles Esc inside it.
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        squash();
      }}
    >
      {children}
      {hasCollapseButton && (
        <button
          type="button"
          className="icon-button project-bar-collapse"
          aria-label="Close"
          onClick={squash}
        >
          <ArrowIcon direction="up" />
        </button>
      )}
    </li>
  );
}

// The width of the list the bar is in, which a collapsed bar fills. Without a
// list, or where the list is the wider, the bar's own width is kept.
export function findListWidth(bar: HTMLElement, barWidth: number) {
  const list = bar.parentElement;
  return list ? Math.min(list.clientWidth, barWidth) : barWidth;
}
