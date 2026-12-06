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
// scrolls until the box is above the keyboard. Where its content runs out
// first, it gets just enough room below its content for the box to rise.
// Returns a function that stops and takes the room away.
export function keepAboveKeyboard(box: HTMLElement, list: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const { scroller } = findDragScroller(list);
  const paddingBefore = scroller.style.paddingBottom;
  const paddingAtRest = parseFloat(getComputedStyle(scroller).paddingBottom);
  let room = 0;
  let frame = 0;
  const keep = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (document.activeElement !== box) return;
      const step = calculateKeyboardScroll(
        box.getBoundingClientRect().bottom,
        viewport.offsetTop + viewport.height,
      );
      if (step <= 0) return;
      const scrollable =
        scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
      if (step > scrollable) {
        room += step - scrollable;
        scroller.style.paddingBottom = `${paddingAtRest + room}px`;
      }
      scroller.scrollTop += step;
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
