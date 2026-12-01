import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useIsNarrow } from "./use-is-narrow";

function Width() {
  return <p>{useIsNarrow() ? "narrow" : "wide"}</p>;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useIsNarrow", () => {
  it("follows the window's width across 50rem", () => {
    const query = Object.assign(new EventTarget(), { matches: false });
    const matchMedia = vi.fn(() => query);
    vi.stubGlobal("matchMedia", matchMedia);
    render(<Width />);
    expect(screen.getByText("wide")).toBeTruthy();
    expect(matchMedia).toHaveBeenCalledWith("(max-width: 50rem)");
    act(() => {
      query.matches = true;
      query.dispatchEvent(new Event("change"));
    });
    expect(screen.getByText("narrow")).toBeTruthy();
  });

  it("is not narrow where matchMedia is missing", () => {
    vi.stubGlobal("matchMedia", undefined);
    render(<Width />);
    expect(screen.getByText("wide")).toBeTruthy();
  });
});
