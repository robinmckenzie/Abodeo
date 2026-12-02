import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { chooseAppearance } from "./appearance";
import { AppearanceControl } from "./appearance-control";

const readPressed = () =>
  screen
    .getAllByRole("button")
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.textContent);

describe("AppearanceControl", () => {
  afterEach(() => {
    cleanup();
    chooseAppearance("device");
  });

  it("offers light, dark and same as my device, which is the default", () => {
    render(<AppearanceControl />);
    for (const name of ["Light", "Dark", "Same as my device"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    expect(readPressed()).toEqual(["Device"]);
  });

  it("shows and applies the choice", () => {
    render(<AppearanceControl />);
    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(readPressed()).toEqual(["Dark"]);
    expect(document.documentElement.dataset.appearance).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "Same as my device" }));
    expect(readPressed()).toEqual(["Device"]);
    expect(document.documentElement.dataset.appearance).toBeUndefined();
  });
});
