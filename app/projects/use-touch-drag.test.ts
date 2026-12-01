import { describe, expect, it } from "vitest";

import { findDropPlace } from "./use-touch-drag";

// Three rows, 40 high, from the top.
const rows = [0, 40, 80].map((top) => ({ top, bottom: top + 40 }));

describe("findDropPlace", () => {
  it("is the row's own place until the pointer passes another's middle", () => {
    expect(findDropPlace(rows, 1, 60)).toBe(1);
    expect(findDropPlace(rows, 1, 30)).toBe(1);
    expect(findDropPlace(rows, 1, 99)).toBe(1);
  });

  it("is the other's place once past its middle", () => {
    expect(findDropPlace(rows, 1, 10)).toBe(0);
    expect(findDropPlace(rows, 1, 101)).toBe(2);
  });

  it("is an end of the list anywhere beyond it", () => {
    expect(findDropPlace(rows, 2, -500)).toBe(0);
    expect(findDropPlace(rows, 0, 5000)).toBe(2);
  });
});
