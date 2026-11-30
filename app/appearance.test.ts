import { readFileSync } from "node:fs";

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  appearanceAttribute,
  appearanceScript,
  appearanceStorageKey,
  chooseAppearance,
  useAppearance,
} from "./appearance";

const readMark = () =>
  document.documentElement.getAttribute(appearanceAttribute);

// Runs the head's script on an unmarked page, as the next load does.
function reload() {
  document.documentElement.removeAttribute(appearanceAttribute);
  new Function(appearanceScript)();
}

describe("appearance", () => {
  afterEach(() => {
    cleanup();
    chooseAppearance("device");
  });

  it("follows the device until a choice is made", () => {
    reload();
    expect(readMark()).toBeNull();
  });

  it.each(["light", "dark"] as const)("keeps %s after a reload", (choice) => {
    chooseAppearance(choice);
    expect(readMark()).toBe(choice);
    reload();
    expect(readMark()).toBe(choice);
  });

  it("goes back to following the device", () => {
    chooseAppearance("dark");
    chooseAppearance("device");
    expect(readMark()).toBeNull();
    expect(localStorage.getItem(appearanceStorageKey)).toBeNull();
    reload();
    expect(readMark()).toBeNull();
  });

  describe("where the browser can wipe", () => {
    const root = document.documentElement;
    let wipes: { apply: () => void; finish: () => void }[] = [];

    beforeEach(() => {
      wipes = [];
      document.startViewTransition = ((apply: () => void) => {
        const finished = new Promise<void>((finish) => {
          wipes.push({ apply, finish });
        });
        return { ready: Promise.reject(new Error("skipped")), finished };
      }) as unknown as typeof document.startViewTransition;
    });

    afterEach(() => {
      Reflect.deleteProperty(document, "startViewTransition");
      root.className = "";
    });

    it("saves the choice at once and applies it in the wipe", () => {
      chooseAppearance("dark");
      expect(localStorage.getItem(appearanceStorageKey)).toBe("dark");
      expect(readMark()).toBeNull();
      wipes[0].apply();
      expect(readMark()).toBe("dark");
    });

    it("marks the root until the last wipe ends", async () => {
      chooseAppearance("dark");
      chooseAppearance("light");
      wipes[0].finish();
      await new Promise((resolve) => setTimeout(resolve));
      expect(root.className).toBe("is-wiping-appearance");
      wipes[1].finish();
      await new Promise((resolve) => setTimeout(resolve));
      expect(root.className).toBe("");
    });
  });

  // The privacy page is a static file, so it has a copy of the script.
  it("is applied by the same script on the privacy page", () => {
    const page = readFileSync("public/privacy.html", "utf8");
    expect(page.replaceAll("\r\n", "\n")).toContain(appearanceScript);
  });

  it("tells the control about a choice", () => {
    const { result } = renderHook(() => useAppearance());
    expect(result.current).toBe("device");
    act(() => chooseAppearance("dark"));
    expect(result.current).toBe("dark");
  });
});
