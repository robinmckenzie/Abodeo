import { findDragScroller } from "./drag-scroll";

// Room left between a box being typed in and the on-screen keyboard.
const gap = 12;

// Pixels to scroll down so that a box's foot is just above the visible foot of
// the screen, or 0 if it is already above it.
export function calculateKeyboardScroll(boxBottom: number, visibleBottom: number) {
  return Math.max(0, Math.ceil(boxBottom + gap - visibleBottom));
}

// Room added below what scrolls, so that a title can rise above the keyboard
// even where the content runs out first. On an iPhone the window shrinks when
// the keyboard opens, and moving from one title to another closes the keyboard
// for a moment, which let the window grow back, cut its scroll back to fit,
// and scroll up again once the keyboard returned. So when an edit ends, the
// room holds the window where it is for a moment, in case another starts.
type Room = {
  paddingBefore: string;
  paddingAtRest: number;
  height: number;
  stopRelease: (() => void) | null;
};
const rooms = new WeakMap<HTMLElement, Room>();
const releaseDelay = 600;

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

// Scrolls to a place, with just enough room below the content to reach it.
function scrollWithRoom(scroller: HTMLElement, room: Room, scrollTop: number) {
  const furthest =
    scroller.scrollHeight - room.height - scroller.clientHeight;
  const height = Math.max(0, Math.ceil(scrollTop - furthest));
  if (height !== room.height) {
    room.height = height;
    scroller.style.paddingBottom = `${room.paddingAtRest + height}px`;
  }
  scroller.scrollTop = scrollTop;
}

function releaseRoom(scroller: HTMLElement, viewport: VisualViewport) {
  const room = rooms.get(scroller);
  if (!room) return;
  const heldAt = scroller.scrollTop;
  let timer = 0;
  const release = () => {
    room.stopRelease?.();
    rooms.delete(scroller);
    scroller.style.paddingBottom = room.paddingBefore;
  };
  const hold = () => {
    window.clearTimeout(timer);
    scrollWithRoom(scroller, room, heldAt);
    timer = window.setTimeout(release, releaseDelay);
  };
  viewport.addEventListener("resize", hold);
  room.stopRelease = () => {
    window.clearTimeout(timer);
    viewport.removeEventListener("resize", hold);
  };
  timer = window.setTimeout(release, releaseDelay);
}

// On a phone the on-screen keyboard can cover a task's title as it is
// edited, as Safari does not scroll the project's floating window to show it.
// Whenever the visible part of the screen changes size, what the list is in
// scrolls until the box is above the keyboard, with only the room it needs.
// Returns a function that stops, and takes the room away soon after unless
// another title is edited.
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
      scrollWithRoom(scroller, room, scroller.scrollTop + step);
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
