import { afterEach, describe, expect, it } from "vitest";

import { calculateDragScroll, findDragScroller, scrollForDrag } from "./drag-scroll";

describe("calculateDragScroll", () => {
  it("does not scroll in the middle of the list", () => {
    expect(calculateDragScroll(200, 100, 300)).toBe(0);
  });

  it("scrolls up near the top edge and anywhere above the list", () => {
    expect(calculateDragScroll(120, 100, 300)).toBeLessThan(0);
    expect(calculateDragScroll(-500, 100, 300)).toBeLessThan(0);
  });

  it("scrolls down near the bottom edge and anywhere below the list", () => {
    expect(calculateDragScroll(280, 100, 300)).toBeGreaterThan(0);
    expect(calculateDragScroll(900, 100, 300)).toBeGreaterThan(0);
  });

  it("scrolls faster the further the pointer goes, up to a limit", () => {
    const near = Math.abs(calculateDragScroll(145, 100, 300));
    const far = Math.abs(calculateDragScroll(60, 100, 300));
    const farther = Math.abs(calculateDragScroll(-900, 100, 300));
    expect(far).toBeGreaterThan(near);
    expect(farther).toBe(Math.abs(calculateDragScroll(-9000, 100, 300)));
  });
});

// Gives an element a place in the window, as jsdom has no layout.
function place(element: Element, top: number, bottom: number) {
  element.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
}

const find = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!;

// A list from 300 to 1500 in a window 800 high, whose title ends at 60.
function renderWindow(listStyle: string) {
  document.body.innerHTML = `<div class="project-window">
    <div class="project-form-title" style="position: sticky"></div>
    <ul style="${listStyle}"></ul>
  </div>`;
  place(find(".project-window"), 0, 800);
  place(find(".project-form-title"), 0, 60);
  place(find("ul"), 300, 1500);
}

describe("findDragScroller", () => {
  afterEach(() => document.body.replaceChildren());

  it("is the list where it scrolls by itself", () => {
    renderWindow("overflow-y: auto");
    expect(findDragScroller(find("ul"))).toEqual({
      scroller: find("ul"),
      top: 300,
      bottom: 1500,
    });
  });

  it("is otherwise the window, below its title", () => {
    renderWindow("");
    expect(findDragScroller(find("ul"))).toEqual({
      scroller: find(".project-window"),
      top: 60,
      bottom: 800,
    });
  });

  it("is the window's whole height if its title scrolls away", () => {
    renderWindow("");
    find(".project-form-title").style.position = "static";
    expect(findDragScroller(find("ul")).top).toBe(0);
  });

  it("is the page for a project in place, below the screen's title", () => {
    document.body.innerHTML =
      '<div class="screen-title" style="position: sticky"></div><ul></ul>';
    place(find(".screen-title"), 0, 110);
    expect(findDragScroller(find("ul"))).toEqual({
      scroller: document.documentElement,
      top: 110,
      bottom: window.innerHeight,
    });
  });
});

describe("scrollForDrag", () => {
  afterEach(() => document.body.replaceChildren());

  it("scrolls the window, no further than the list's end", () => {
    renderWindow("");
    scrollForDrag(find("ul"), 795);
    expect(find(".project-window").scrollTop).toBeGreaterThan(0);

    const before = find(".project-window").scrollTop;
    place(find("ul"), -400, 800);
    scrollForDrag(find("ul"), 795);
    expect(find(".project-window").scrollTop).toBe(before);
  });
});
