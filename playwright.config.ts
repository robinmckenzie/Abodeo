import { defineConfig } from "@playwright/test";

// The smoke suite (AD #26 Add Playwright Checks): a few fixed browser checks,
// run as `npm run smoke` once per stage, not by `npm test`. It starts its own
// development server from this folder on a port kept for it, so that it never
// tests another folder's server, and stops it afterwards.
const port = 5190;

// Playwright sets FORCE_COLOR for the processes it starts, and Node warns in
// each of them when NO_COLOR, which agents' shells set, is set too.
delete process.env.NO_COLOR;

export default defineConfig({
  testDir: "smoke",
  outputDir: "test-results",
  workers: 1,
  retries: 0,
  // One dot per test. A failure prints the error and its screenshot's path.
  reporter: "dot",
  use: {
    baseURL: `http://localhost:${port}`,
    // The Chrome already installed, so no browser is downloaded.
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    // A broken flow fails in seconds, not at the 30-second test timeout.
    actionTimeout: 10_000,
    screenshot: "only-on-failure",
    trace: "off",
    video: "off",
  },
  webServer: {
    command: `npx react-router dev --port ${port} --strictPort`,
    url: `http://localhost:${port}/dashboard`,
    // A server already on the port makes the run fail rather than test it.
    reuseExistingServer: false,
    // Quiet, including the error each page logs for the missing favicon. If
    // the server will not start, `npm run dev` shows why.
    stdout: "ignore",
    stderr: "ignore",
  },
});
