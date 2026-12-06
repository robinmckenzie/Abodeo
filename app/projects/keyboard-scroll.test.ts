// How far a box being typed in scrolls to clear a phone's on-screen keyboard
// (AD #176 Task Rows On Phones).
import { describe, expect, it } from "vitest";

import { calculateKeyboardScroll } from "./keyboard-scroll";

describe("calculateKeyboardScroll", () => {
  it("does not scroll a box already clear of the keyboard", () => {
    expect(calculateKeyboardScroll(300, 344)).toBe(0);
  });

  it("scrolls a covered box to just above the keyboard, leaving a gap", () => {
    expect(calculateKeyboardScroll(400, 344)).toBe(68);
  });

  it("scrolls a box that only touches the keyboard by the gap", () => {
    expect(calculateKeyboardScroll(344, 344)).toBe(12);
  });
});
