import { findDragScroller } from "./drag-scroll";

// Room left between a box being typed in and the on-screen keyboard.
const gap = 12;

// Pixels to scroll down so that a box's foot is just above the visible foot of
// the screen, or 0 if it is already above it.
export function calculateKeyboardScroll(boxBottom: number, visibleBottom: number) {
  return Math.max(0, Math.ceil(boxBottom + gap - visibleBottom));
}

// Room added below what scrolls, kept while the keyboard stays open, so that
// moving from one title to another does not take it away and add it again,
// which made the window jump down and back up.
type Room = {
  paddingBefore: string;
  paddingAtRest: number;
  height: number;
  stopRelease: (() => void) | null;
};
const rooms = new WeakMap<HTMLElement, Room>();

// Taller than any gap left by the browser's own bars, shorter than a keyboard.
const keyboardMinimum = 80;

function isKeyboardOpen(viewport: VisualViewport) {
  const visibleBottom = viewport.offsetTop + viewport.height;
  return window.innerHeight - visibleBottom > keyboardMinimum;
}

function takeRoom(scroller: HTMLElement) {
  const room = rooms.get(scroller);
  if (room) {
    room.stopRelease?.();
    room.stopRelease = null;
    return room;
  }
  const added: Room = {
    paddingBefore: scroller.style.paddingBottom,
    paddingAtRest: parseFloat(getComputedStyle(scroller).paddingBottom),
    height: 0,
    stopRelease: null,
  };
  rooms.set(scroller, added);
  return added;
}

// Takes the room away once the keyboard has stayed closed for a moment,
// unless another title is edited first. The keyboard may close and open
// again as one title's edit ends and the next one's starts.
const releaseDelay = 400;

function releaseRoom(scroller: HTMLElement, viewport: VisualViewport) {
  const room = rooms.get(scroller);
  if (!room) return;
  let timer = 0;
  const release = () => {
    room.stopRelease?.();
    rooms.delete(scroller);
    scroller.style.paddingBottom = room.paddingBefore;
  };
  const check = () => {
    window.clearTimeout(timer);
    if (!isKeyboardOpen(viewport)) timer = window.setTimeout(release, releaseDelay);
  };
  viewport.addEventListener("resize", check);
  room.stopRelease = () => {
    window.clearTimeout(timer);
    viewport.removeEventListener("resize", check);
  };
  check();
}

// On a phone the on-screen keyboard can cover a task's title as it is
// edited, as Safari does not scroll the project's floating window to show it.
// Whenever the visible part of the screen changes size, what the list is in
// scrolls until the box is above the keyboard. Where its content runs out
// first, it gets just enough room below its content for the box to rise.
// Returns a function that stops, and takes the room away once the keyboard
// has closed.
export function keepAboveKeyboard(box: HTMLElement, list: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const { scroller } = findDragScroller(list);
  const room = takeRoom(scroller);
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
        room.height += step - scrollable;
        scroller.style.paddingBottom = `${room.paddingAtRest + room.height}px`;
      }
      scroller.scrollTop += step;
    });
  };
  keep();
  viewport.addEventListener("resize", keep);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", keep);
    releaseRoom(scroller, viewport);
  };
}
