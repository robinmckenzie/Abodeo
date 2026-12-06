import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Route } from "./+types/root";
import { useSiteVisit } from "./account/use-site-visit";
import { useUsageLabel } from "./account/use-usage-label";
import { appearanceScript } from "./appearance";
import { fadeTuningScript } from "./fade-tuning-panel";
import { hasProjectsScript } from "./projects/project-storage";
import { sizeTuningScript } from "./size-sliders";
import "./app.css";

// Set by vite.config.ts: the preview's commit, or empty.
declare const __PREVIEW_COMMIT__: string;

// Preview branch only: live measurements of the keyboard and the project's
// floating window, for checking AD #176 on an iPhone.
function PreviewReadout() {
  const [text, setText] = useState("");
  // A modal dialog, such as the project's window, is drawn above everything
  // else, so the readout goes inside the topmost one that is open.
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const viewport = window.visualViewport;
      const scroller = document.querySelector<HTMLElement>(".project-window");
      const box = document.activeElement;
      const dialogs = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
      setDialog(dialogs[dialogs.length - 1] ?? null);
      const round = (value: number | undefined) =>
        value === undefined ? "-" : Math.round(value);
      setText(
        [
          `ih ${round(window.innerHeight)}`,
          `vv ${round(viewport?.height)}+${round(viewport?.offsetTop)}`,
          `st ${round(scroller?.scrollTop)}`,
          `sh ${round(scroller?.scrollHeight)}`,
          `ch ${round(scroller?.clientHeight)}`,
          `pb ${scroller ? scroller.style.paddingBottom || "-" : "-"}`,
          `box ${box instanceof HTMLTextAreaElement ? round(box.getBoundingClientRect().bottom) : "-"}`,
          `win ${round(document.scrollingElement?.scrollTop)}`,
        ].join(" "),
      );
    }, 250);
    return () => window.clearInterval(timer);
  }, []);
  const readout = (
    <div className="preview-commit" aria-hidden="true">
      {__PREVIEW_COMMIT__}
      {text && <div>{text}</div>}
    </div>
  );
  return dialog ? createPortal(readout, dialog) : readout;
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // appearanceScript and hasProjectsScript mark this element before the app
    // loads, which React would otherwise report as a hydration mismatch.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        {/* Applies the light or dark appearance the person chose from the
            first frame. */}
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        {/* Apply values saved by the fade tuning panel and the size sliders
            before the page first appears. */}
        <script dangerouslySetInnerHTML={{ __html: fadeTuningScript }} />
        <script dangerouslySetInnerHTML={{ __html: sizeTuningScript }} />
        {/* Hides the Get Started button from the first frame when projects
            are saved. */}
        <script dangerouslySetInnerHTML={{ __html: hasProjectsScript }} />
      </head>
      <body>
        {children}
        {__PREVIEW_COMMIT__ && (
<PreviewReadout />
        )}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  useUsageLabel();
  // After useUsageLabel, so that a label in the address is saved first.
  useSiteVisit();
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Oops!";
  let details = "An unexpected error occurred.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : "Error";
    details =
      error.status === 404
        ? "The requested page could not be found."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="error">
      <h1>{message}</h1>
      <p>{details}</p>
      {stack && (
        <pre>
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
