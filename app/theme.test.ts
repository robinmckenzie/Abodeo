import { afterEach, describe, expect, it, vi } from "vitest";

import { themeScript, toggleTheme } from "./theme";

const root = document.documentElement;

function runThemeScript({ isDeviceDark }: { isDeviceDark: boolean }) {
  vi.stubGlobal("matchMedia", () => ({ matches: isDeviceDark }));
  new Function(themeScript)();
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  root.removeAttribute("data-theme");
});

describe("themeScript", () => {
  it("follows the device's setting until a choice is saved", () => {
    runThemeScript({ isDeviceDark: true });
    expect(root.dataset.theme).toBe("dark");
    runThemeScript({ isDeviceDark: false });
    expect(root.dataset.theme).toBe("light");
  });
});

describe("toggleTheme", () => {
  it("switches both ways, and the saved choice overrides the device's setting", () => {
    runThemeScript({ isDeviceDark: true });
    toggleTheme();
    expect(root.dataset.theme).toBe("light");
    runThemeScript({ isDeviceDark: true });
    expect(root.dataset.theme).toBe("light");
    toggleTheme();
    expect(root.dataset.theme).toBe("dark");
    runThemeScript({ isDeviceDark: false });
    expect(root.dataset.theme).toBe("dark");
  });
});
