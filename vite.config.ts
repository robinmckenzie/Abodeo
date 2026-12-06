import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, loadEnv, type Plugin } from "vite";

// The settings sign-in reads in development, from .env.local. DATABASE_URL,
// production's account store, is never loaded.
const localAccountVariables = [
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "AUTH_DATABASE_URL",
  // AD #94: the email about a visit. Optional.
  "RESEND_API_KEY",
  "VISIT_ALERT_TO",
  "VISIT_ALERT_FROM",
  "VISIT_ALERT_IGNORE_LABELS",
  "VISIT_ALERT_COOLDOWN_MINUTES",
  "VISIT_ALERT_HOURLY_LIMIT",
  // AD #201: true lets this local copy send those emails.
  "VISIT_ALERT_LOCAL",
  // AD #141: the account that may see the demo activity page.
  "DEMO_ACTIVITY_EMAIL",
];

export default defineConfig({
  plugins: [reactRouter(), loadLocalAccountSettings()],
  // A preview's commit, shown in a corner so that Robin can tell which build
  // a phone has loaded. Vercel sets both when building; it is empty in
  // production and elsewhere.
  define: {
    __PREVIEW_COMMIT__: JSON.stringify(
      process.env.VERCEL_ENV === "preview"
        ? (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7)
        : "",
    ),
  },
  resolve: {
    tsconfigPaths: true,
  },
});

// Gives the development server's sign-in code its settings from the .env
// files, which Vite otherwise passes only to browser code, and only with its
// VITE_ prefix. A variable already set in the shell is kept.
function loadLocalAccountSettings(): Plugin {
  return {
    name: "abodeo-local-account-settings",
    apply: "serve",
    configResolved(config) {
      if (config.envDir === false) return;
      const env = loadEnv(config.mode, config.envDir, localAccountVariables);
      for (const name of localAccountVariables) {
        if (env[name] !== undefined && process.env[name] === undefined) {
          process.env[name] = env[name];
        }
      }
    },
  };
}
