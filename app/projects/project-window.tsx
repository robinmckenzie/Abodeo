// The floating-window presentation: the form in a dialog centred over the
// dashboard, which keeps focus inside it while it is open.
import { useLayoutEffect, useRef } from "react";

import { raiseFloatingMessages } from "../ui/floating-messages";

export function ProjectWindow({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Opens before the form focuses its first field, which it could not do in
  // a closed dialog.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    raiseFloatingMessages();
    const unlockPage = lockPageOnTouch();
    return () => {
      dialog?.close();
      unlockPage();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="project-window"
      // Esc closes the project through the dashboard, which then removes
      // the dialog, rather than the browser closing it directly.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}

// On a touch screen, the page behind the window is held where it is while
// the window is open. Otherwise Safari scrolls it a little each time a box in
// the window gains focus, until it can go no further, and the window bounces.
// Returns a function that lets the page go, back where it was.
function lockPageOnTouch() {
  if (!window.matchMedia?.("(pointer: coarse)").matches) return () => {};
  const body = document.body;
  const scrollY = window.scrollY;
  const before = {
    position: body.style.position,
    top: body.style.top,
    width: body.style.width,
  };
  body.style.position = "fixed";
  body.style.top = `-${scrollY}px`;
  body.style.width = "100%";
  return () => {
    body.style.position = before.position;
    body.style.top = before.top;
    body.style.width = before.width;
    window.scrollTo(0, scrollY);
  };
}
