import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, renderHook } from "@testing-library/react";

import { describeClickTarget } from "./demo-clicks";
import { useDemoClicks } from "./use-demo-clicks";

function place(html: string) {
  document.body.innerHTML = html;
  return document.body.querySelector<HTMLElement>("[data-target]")!;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("describeClickTarget", () => {
  it("names a button by its text, also from inside it", () => {
    expect(
      describeClickTarget(
        place('<button><span data-target> Next </span><kbd></kbd></button>'),
      ),
    ).toBe('button "Next"');
  });

  it("prefers the aria-label", () => {
    expect(
      describeClickTarget(
        place('<button aria-label="Close" data-target>×</button>'),
      ),
    ).toBe('button "Close"');
  });

  it("names a link whose only content is an image by its alt text, as Get Started", () => {
    expect(
      describeClickTarget(
        place('<a href="/dashboard"><img alt="Get Started" data-target></a>'),
      ),
    ).toBe('link "Get Started"');
  });

  it("names a field by its label, never by what it holds", () => {
    const field = place(
      '<label for="t">Title</label><input id="t" value="Secret plans" data-target>',
    );
    expect(describeClickTarget(field)).toBe('field "Title"');
  });

  it("names a field by its placeholder when it has no label", () => {
    expect(
      describeClickTarget(place('<input placeholder="Add a task" data-target>')),
    ).toBe('field "Add a task"');
  });

  it("names a control by its role", () => {
    expect(
      describeClickTarget(
        place('<div role="option"><span data-target>Sam</span></div>'),
      ),
    ).toBe('option "Sam"');
  });

  it("gives the tag of something that is not a control, and calls the tour's dimmed page the overlay", () => {
    expect(describeClickTarget(place("<section><p data-target>Hi</p></section>")))
      .toBe("p");
    expect(
      describeClickTarget(
        place('<svg class="driver-overlay"><path data-target></path></svg>'),
      ),
    ).toBe("tour overlay");
  });

  it("shortens a long name", () => {
    const name = describeClickTarget(
      place(`<button data-target>${"a".repeat(200)}</button>`),
    );
    expect(name).toBe(`button "${"a".repeat(80)}"`);
  });
});

describe("useDemoClicks", () => {
  // jsdom cannot make a trusted click, so the hook's listener is called
  // with one stood in for a visitor's.
  function listenAsVisitor() {
    const add = vi.spyOn(window, "addEventListener");
    return (target: Element) => {
      const [, listener] = add.mock.calls.find(([type]) => type === "click")!;
      (listener as (event: unknown) => void)({ isTrusted: true, target });
    };
  }

  it("reports the visitor's clicks while active, heard at the window before the page", () => {
    const button = place("<button data-target>Next</button>");
    const clickAsVisitor = listenAsVisitor();
    const report = vi.fn();
    renderHook(() => useDemoClicks(true, report));
    expect(vi.mocked(window.addEventListener)).toHaveBeenCalledWith(
      "click",
      expect.any(Function),
      true,
    );
    clickAsVisitor(button);
    expect(report).toHaveBeenCalledWith({
      kind: "click",
      target: 'button "Next"',
    });
  });

  it("leaves out the tour's simulated clicks", () => {
    const button = place("<button data-target>Next</button>");
    const report = vi.fn();
    renderHook(() => useDemoClicks(true, report));
    fireEvent.click(button);
    button.click();
    expect(report).not.toHaveBeenCalled();
  });

  it("listens for nothing outside the demo", () => {
    const add = vi.spyOn(window, "addEventListener");
    renderHook(() => useDemoClicks(false, vi.fn()));
    expect(add.mock.calls.some(([type]) => type === "click")).toBe(false);
  });
});
