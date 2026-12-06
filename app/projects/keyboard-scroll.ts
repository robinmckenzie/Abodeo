import { findDragScroller } from "./drag-scroll";

// Room left between a box being typed in and the on-screen keyboard.
const gap = 12;

// Pixels to scroll down so that a box's foot is just above the visible foot of
// the screen, or 0 if it is already above it.
export function calculateKeyboardScroll(boxBottom: number, visibleBottom: number) {
  return Math.max(0, Math.ceil(boxBottom + gap - visibleBottom));
}

// On a phone the on-screen keyboard can cover a task's title as it is
// edited, as Safari does not scroll the project's floating window to show it.
// Scrolls what the list is in until the box is above the keyboard, whenever
// the visible part of the screen changes size. Returns a function that stops.
export function keepAboveKeyboard(box: HTMLElement, list: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  let frame = 0;
  const keep = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (document.activeElement !== box) return;
      const visibleBottom = viewport.offsetTop + viewport.height;
      const step = calculateKeyboardScroll(
        box.getBoundingClientRect().bottom,
        visibleBottom,
      );
      if (step > 0) findDragScroller(list).scroller.scrollTop += step;
    });
  };
  keep();
  viewport.addEventListener("resize", keep);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", keep);
  };
}
