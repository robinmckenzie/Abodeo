import { findDragScroller } from "./drag-scroll";

// Room left between a box being typed in and the on-screen keyboard.
const gap = 12;

// Pixels to scroll down so that a box's foot is just above the visible foot of
// the screen, or 0 if it is already above it.
export function calculateKeyboardScroll(boxBottom: number, visibleBottom: number) {
  return Math.max(0, Math.ceil(boxBottom + gap - visibleBottom));
}

// On a phone the on-screen keyboard can cover a task's title as it is
// edited, or the box for adding tasks, as Safari does not scroll the
// project's floating window to show them.
// Whenever the visible part of the screen changes size, what the list is in
// scrolls until the box is above the keyboard. The window may not have
// finished shrinking yet, which stops a scroll short, so it tries again each
// frame for a while. Returns a function that stops.
const keepFrames = 40;

// within: the task list, or another part of the window that does not scroll
// by itself.
export function keepAboveKeyboard(box: HTMLElement, within: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport || !window.matchMedia?.("(pointer: coarse)").matches) return () => {};
  const { scroller } = findDragScroller(within);
  let frame = 0;
  const keep = () => {
    cancelAnimationFrame(frame);
    let framesLeft = keepFrames;
    const tryScroll = () => {
      if (document.activeElement !== box) return;
      const step = calculateKeyboardScroll(
        box.getBoundingClientRect().bottom,
        viewport.offsetTop + viewport.height,
      );
      if (step > 0) scroller.scrollTop += step;
      framesLeft -= 1;
      if (framesLeft > 0) frame = requestAnimationFrame(tryScroll);
    };
    frame = requestAnimationFrame(tryScroll);
  };
  keep();
  viewport.addEventListener("resize", keep);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", keep);
  };
}
