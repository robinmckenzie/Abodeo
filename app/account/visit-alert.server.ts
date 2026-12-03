// The email to Robin about a visit (AD #94 Log Visits Before Sign-In), and
// the sending that the demo's emails (AD #140) share, through Resend with a
// plain fetch. The settings come from the environment and are never logged:
// with no key or address, or on a local copy (AD #201), no email is sent.
import type { AccountDeployment } from "./account-config.server";

type Environment = Record<string, string | undefined>;
type Fetch = typeof fetch;

export type VisitAlertSettings = {
  apiKey: string;
  to: string;
  from: string;
  // Lower case labels that never send an email, such as Robin's own.
  ignoredLabels: string[];
  // No second email for a label within this many minutes.
  cooldownMinutes: number;
  // No more than this many emails in any hour, however many labels are sent,
  // because anyone can send a visit.
  hourlyLimit: number;
};

export type VisitAlert = {
  label: string;
  welcome: boolean;
  country: string;
  city: string;
  visitedAt: Date;
};

// Resend's test sender can send only to the Resend account's own address.
const defaultSender = "onboarding@resend.dev";

export const visitAlertTimeout = 3000;

// The cooldown when VISIT_ALERT_COOLDOWN_MINUTES is not set: none, because
// every visit matters to Robin.
export const defaultCooldownMinutes = 0;

// The hourly limit when VISIT_ALERT_HOURLY_LIMIT is not set.
export const defaultHourlyLimit = 20;

function read(env: Environment, name: string) {
  return env[name]?.trim() || undefined;
}

// A whole number, 0 or more. Anything else uses the default.
function readCount(env: Environment, name: string, fallback: number) {
  const text = read(env, name);
  return text !== undefined && /^\d{1,5}$/.test(text) ? Number(text) : fallback;
}

// Robin's own labels, lower case. They send no visit email and (AD #138) show
// the control that saves the demo seed. Read apart from the alert settings,
// which exist only where Resend is set up.
export function readIgnoredLabels(env: Environment) {
  return (read(env, "VISIT_ALERT_IGNORE_LABELS") ?? "")
    .split(",")
    .map((label) => label.trim().toLowerCase())
    .filter((label) => label !== "");
}

// AD #201: a local copy sends no email unless VISIT_ALERT_LOCAL is true, so
// that agents' browser checks on a copy with the settings in .env.local do
// not email Robin about visitors who are not real.
function isLocalEmailOn(env: Environment) {
  return read(env, "VISIT_ALERT_LOCAL")?.toLowerCase() === "true";
}

export function readVisitAlertSettings(
  env: Environment,
  deployment: AccountDeployment,
): VisitAlertSettings | undefined {
  if (deployment === "local" && !isLocalEmailOn(env)) return undefined;
  const apiKey = read(env, "RESEND_API_KEY");
  const to = read(env, "VISIT_ALERT_TO");
  if (!apiKey || !to) return undefined;
  return {
    apiKey,
    to,
    from: read(env, "VISIT_ALERT_FROM") ?? defaultSender,
    ignoredLabels: readIgnoredLabels(env),
    cooldownMinutes: readCount(
      env,
      "VISIT_ALERT_COOLDOWN_MINUTES",
      defaultCooldownMinutes,
    ),
    hourlyLimit: readCount(env, "VISIT_ALERT_HOURLY_LIMIT", defaultHourlyLimit),
  };
}

export function formatVisitAlert(alert: VisitAlert) {
  const who = alert.label || "unknown visitor (no label)";
  const place = [alert.city, alert.country].filter(Boolean).join(", ");
  return {
    subject: `Abodeo visit: ${alert.label || "Unknown visitor"}`,
    text: [
      "Someone opened Abodeo.",
      `Label: ${who}`,
      `Welcome screen requested: ${alert.welcome ? "yes" : "no"}`,
      `Place: ${place || "unknown"}`,
      `Time (UTC): ${alert.visitedAt.toISOString()}`,
    ].join("\n"),
  };
}

export type Email = { subject: string; text: string };

// The longest wait for Resend's rate limit before trying once more.
const maxRetryWait = 2000;

// Resend answers 429 both for its rate limit, which passes in a second or
// so, and for a daily or monthly quota used up, which does not.
async function isQuotaUsedUp(response: Response) {
  try {
    const body: unknown = await response.json();
    const name =
      typeof body === "object" && body !== null
        ? (body as { name?: unknown }).name
        : undefined;
    return name === "daily_quota_exceeded" || name === "monthly_quota_exceeded";
  } catch {
    return false;
  }
}

// How long Resend asks for before trying again, in milliseconds, at most
// maxRetryWait.
function readRetryWait(response: Response) {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds * 1000, maxRetryWait)
    : 1000;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Sends one email to Robin through Resend. Several in quick succession, as
// when a demo visitor presses Next quickly, can meet Resend's rate limit, so
// a 429 for that is tried once more after the wait Resend gives.
export async function sendEmail(
  settings: VisitAlertSettings,
  { subject, text }: Email,
  fetchFn: Fetch = fetch,
  timeout = visitAlertTimeout,
  waitFn: (ms: number) => Promise<unknown> = wait,
) {
  const post = () =>
    fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: settings.from,
        to: [settings.to],
        subject,
        text,
      }),
      signal: AbortSignal.timeout(timeout),
    });
  let response = await post();
  if (response.status === 429 && !(await isQuotaUsedUp(response))) {
    await waitFn(readRetryWait(response));
    response = await post();
  }
  if (!response.ok) throw new Error(`visit_alert_${response.status}`);
}

export function sendVisitAlert(
  settings: VisitAlertSettings,
  alert: VisitAlert,
  fetchFn: Fetch = fetch,
  timeout = visitAlertTimeout,
) {
  return sendEmail(settings, formatVisitAlert(alert), fetchFn, timeout);
}
