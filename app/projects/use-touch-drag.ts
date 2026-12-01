// Moving a row of a list by its handle with a finger (AD #176 Task Rows On
// Phones). The browser's own dragging only starts after a long press, whose
// length a page cannot change, so by touch the row is picked up at once and
// follows the finger here. A mouse uses the browser's own dragging.
import { useEffect, useRef } from "react";

import { canAnimate } from "../ui/can-animate";
import { scrollForDrag } from "./drag-scroll";
import { slideTiming } from "./slide-timing";

// How far the finger goes before the row moves, so that a tap does not.
const slack = 4;

// Where the row at the index would go: how many of the others have their
// middle above the pointer.
export function findDropPlace(
  rows: readonly { top: number; bottom: number }[],
  from: number,
  pointerY: number,
) {
  return rows.filter(
    ({ top, bottom }, index) => index !== from && (top + bottom) / 2 < pointerY,
  ).length;
}

type Carry = {
  pointerId: number;
  id: string;
  handle: HTMLElement;
  row: HTMLElement;
  list: HTMLElement;
  startY: number;
  // From the row's top to the finger.
  grip: number;
  pointerY: number;
  hasMoved: boolean;
  shift: number;
  from: number;
  to: number;
  frame: number;
};

export function useTouchDrag({
  onStart,
  onPlace,
  onDrop,
  onEnd,
}: {
  onStart: (id: string) => void;
  // The place the row would go to, and the one it is in.
  onPlace: (to: number, from: number) => void;
  // The row stays where the finger left it, until whoever moves it there
  // clears its transform.
  onDrop: (id: string, to: number, row: HTMLElement) => void;
  // However the drag ended, before onDrop.
  onEnd: () => void;
}) {
  const carryRef = useRef<Carry | null>(null);
  useEffect(
    () => () => {
      if (carryRef.current) cancelAnimationFrame(carryRef.current.frame);
    },
    [],
  );

  // Puts the row under the finger, and finds the place it would go to.
  const placeRow = (carry: Carry) => {
    if (!carry.hasMoved) return;
    const rows = [...carry.list.children].map((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return row === carry.row
        ? { top: top - carry.shift, bottom: bottom - carry.shift }
        : { top, bottom };
    });
    const from = [...carry.list.children].indexOf(carry.row);
    const place = rows[from];
    // Not past the list's ends.
    carry.shift = Math.min(
      Math.max(carry.pointerY - carry.grip, rows[0].top) - place.top,
      rows[rows.length - 1].bottom - place.bottom,
    );
    carry.row.style.transform = `translateY(${carry.shift}px)`;
    const to = findDropPlace(rows, from, carry.pointerY);
    if (to !== carry.to || from !== carry.from) onPlace(to, from);
    carry.to = to;
    carry.from = from;
  };

  // Once per frame, as the list moves under the finger while it scrolls.
  const follow = (carry: Carry) => {
    if (carry.hasMoved) scrollForDrag(carry.list, carry.pointerY);
    placeRow(carry);
    carry.frame = requestAnimationFrame(() => follow(carry));
  };

  const movePointer = (carry: Carry, clientY: number) => {
    carry.pointerY = clientY;
    if (Math.abs(clientY - carry.startY) > slack) carry.hasMoved = true;
  };

  const end = (event: React.PointerEvent, isDropped: boolean) => {
    const carry = carryRef.current;
    if (!carry || carry.pointerId !== event.pointerId) return;
    carryRef.current = null;
    cancelAnimationFrame(carry.frame);
    carry.handle.draggable = true;
    // The finger may have moved since the last frame.
    if (isDropped) {
      movePointer(carry, event.clientY);
      placeRow(carry);
    }
    onEnd();
    if (isDropped && carry.to !== carry.from) {
      onDrop(carry.id, carry.to, carry.row);
    } else {
      carry.row.style.transform = "";
      if (carry.shift !== 0 && canAnimate(carry.row)) {
        carry.row.animate(
          [{ transform: `translateY(${carry.shift}px)` }, { transform: "none" }],
          slideTiming,
        );
      }
    }
  };

  // For the handle of the row with the id.
  return (id: string) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      const row = event.currentTarget.closest("li");
      const list = row?.parentElement;
      if (event.pointerType !== "touch" || carryRef.current || !row || !list) {
        return;
      }
      // A long press would otherwise start the browser's own dragging.
      event.currentTarget.draggable = false;
      for (const animation of row.getAnimations?.() ?? []) animation.cancel();
      const from = [...list.children].indexOf(row);
      const carry: Carry = {
        pointerId: event.pointerId,
        id,
        handle: event.currentTarget,
        row,
        list,
        startY: event.clientY,
        grip: event.clientY - row.getBoundingClientRect().top,
        pointerY: event.clientY,
        hasMoved: false,
        shift: 0,
        from,
        to: from,
        frame: 0,
      };
      carryRef.current = carry;
      onStart(id);
      carry.frame = requestAnimationFrame(() => follow(carry));
    },
    onPointerMove: (event: React.PointerEvent) => {
      const carry = carryRef.current;
      if (!carry || carry.pointerId !== event.pointerId) return;
      movePointer(carry, event.clientY);
    },
    onPointerUp: (event: React.PointerEvent) => end(event, true),
    onPointerCancel: (event: React.PointerEvent) => end(event, false),
  });
}
