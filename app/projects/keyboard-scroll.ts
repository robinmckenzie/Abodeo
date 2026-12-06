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
// Whenever the visible part of the screen changes size, what the list is in
// gets room below its content as tall as the keyboard, so that even the last
// task can rise above it, and scrolls until the box is above the keyboard.
// Returns a function that stops and takes the room away.
export function keepAboveKeyboard(box: HTMLElement, list: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const { scroller } = findDragScroller(list);
  const paddingBefore = scroller.style.paddingBottom;
  const paddingAtRest = parseFloat(getComputedStyle(scroller).paddingBottom);
  let frame = 0;
  const keep = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (document.activeElement !== box) return;
      const visibleBottom = viewport.offsetTop + viewport.height;
      const keyboard = Math.max(0, window.innerHeight - visibleBottom);
      scroller.style.paddingBottom =
        keyboard > 0 ? `${paddingAtRest + keyboard}px` : paddingBefore;
      const step = calculateKeyboardScroll(
        box.getBoundingClientRect().bottom,
        visibleBottom,
      );
      if (step > 0) scroller.scrollTop += step;
    });
  };
  keep();
  viewport.addEventListener("resize", keep);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", keep);
    scroller.style.paddingBottom = paddingBefore;
  };
}
