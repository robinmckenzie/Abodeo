// While a task is dragged, the list scrolls when the pointer is near its top
// or bottom edge, or anywhere beyond it. Browsers only scroll for the last few
// pixels, which is hard to land on.
const edgeSize = 48;
const slowestStep = 2;
const fastestStep = 22;

// Pixels to scroll per frame: negative to go up, positive to go down, 0 to
// stay put. The speed rises the further the pointer is into or past the edge.
export function calculateDragScroll(
  pointerY: number,
  listTop: number,
  listBottom: number,
) {
  const intoTop = listTop + edgeSize - pointerY;
  if (intoTop > 0) return -scaleStep(intoTop);
  const intoBottom = pointerY - (listBottom - edgeSize);
  if (intoBottom > 0) return scaleStep(intoBottom);
  return 0;
}

function scaleStep(distance: number) {
  const fraction = Math.min(distance / (edgeSize * 2), 1);
  return slowestStep + (fastestStep - slowestStep) * fraction;
}

// Scrolls for a dragged task, once per frame. On a phone the list does not
// scroll by itself (AD #176 Task Rows On Phones), so what it is in does, as
// far as the list's own ends, to keep the list under the pointer.
export function scrollForDrag(list: HTMLElement, pointerY: number) {
  const { scroller, top, bottom } = findDragScroller(list);
  const step = calculateDragScroll(pointerY, top, bottom);
  if (scroller === list) {
    scroller.scrollTop += step;
    return;
  }
  const ends = list.getBoundingClientRect();
  scroller.scrollTop +=
    step < 0
      ? Math.max(step, Math.min(0, ends.top - top))
      : Math.min(step, Math.max(0, ends.bottom - bottom));
}

// What scrolls to show more of the list, and the part of the window, from top
// to bottom, in which the list is seen: the list if it scrolls by itself,
// otherwise the project's floating window or the page, below the title that
// stays at its top.
export function findDragScroller(list: HTMLElement) {
  if (getComputedStyle(list).overflowY === "auto") {
    const { top, bottom } = list.getBoundingClientRect();
    return { scroller: list, top, bottom };
  }
  const projectWindow = list.closest<HTMLElement>(".project-window");
  if (projectWindow) {
    const { top, bottom } = projectWindow.getBoundingClientRect();
    return {
      scroller: projectWindow,
      top: findStickyFoot(projectWindow, ".project-form-title") ?? top,
      bottom,
    };
  }
  return {
    scroller: document.documentElement,
    top: findStickyFoot(document, ".screen-title") ?? 0,
    bottom: window.innerHeight,
  };
}

// Null if there is no such title, or it scrolls away.
function findStickyFoot(within: ParentNode, selector: string) {
  const title = within.querySelector(selector);
  return title && getComputedStyle(title).position === "sticky"
    ? title.getBoundingClientRect().bottom
    : null;
}
