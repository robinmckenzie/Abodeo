import { findDragScroller } from "./drag-scroll";

// Room left between a box being typed in and the on-screen keyboard.
const gap = 12;

// Pixels to scroll down so that a box's foot is just above the visible foot of
// the screen, or 0 if it is already above it.
export function calculateKeyboardScroll(boxBottom: number, visibleBottom: number) {
  return Math.max(0, Math.ceil(boxBottom + gap - visibleBottom));
}

// Room added below what scrolls while a title is edited, so that even the
// last task can rise above the keyboard: a quarter of the window's height
// before the keyboard opens, about half an iPhone's keyboard. It stays while
// moving from one title to another, and goes soon after the last edit ends.
const roomShare = 0.25;
const releaseDelay = 600;
const rooms = new WeakMap<
  HTMLElement,
  { paddingBefore: string; cancelRelease: () => void }
>();

function addRoom(scroller: HTMLElement) {
  const room = rooms.get(scroller);
  if (room) {
    room.cancelRelease();
    return;
  }
  const paddingBefore = scroller.style.paddingBottom;
  const paddingAtRest = parseFloat(getComputedStyle(scroller).paddingBottom);
  const height = Math.round(scroller.clientHeight * roomShare);
  scroller.style.paddingBottom = `${paddingAtRest + height}px`;
  rooms.set(scroller, { paddingBefore, cancelRelease: () => {} });
}

function releaseRoom(scroller: HTMLElement) {
  const room = rooms.get(scroller);
  if (!room) return;
  const timer = window.setTimeout(() => {
    rooms.delete(scroller);
    scroller.style.paddingBottom = room.paddingBefore;
  }, releaseDelay);
  room.cancelRelease = () => window.clearTimeout(timer);
}

// On a phone the on-screen keyboard can cover a task's title as it is
// edited, as Safari does not scroll the project's floating window to show it.
// Whenever the visible part of the screen changes size, what the list is in
// scrolls until the box is above the keyboard. Returns a function that stops.
export function keepAboveKeyboard(box: HTMLElement, list: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport || !matchMedia("(pointer: coarse)").matches) return () => {};
  const { scroller } = findDragScroller(list);
  addRoom(scroller);
  let frame = 0;
  const keep = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (document.activeElement !== box) return;
      const step = calculateKeyboardScroll(
        box.getBoundingClientRect().bottom,
        viewport.offsetTop + viewport.height,
      );
      if (step > 0) scroller.scrollTop += step;
    });
  };
  keep();
  viewport.addEventListener("resize", keep);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", keep);
    releaseRoom(scroller);
  };
}
