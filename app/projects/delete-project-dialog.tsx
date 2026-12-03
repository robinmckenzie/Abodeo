// The "Are you sure?" window for deleting a project (AD #62 Delete Projects),
// over the dashboard or the Bin page. It names the project and says what
// happens to what it has: kept with it in the Bin, or lost when it is removed
// for good. Cancel has the focus, so that a stray Enter does not delete
// anything.
import { useId, useLayoutEffect, useRef } from "react";

import { describeKeptInBin, listLosses } from "./delete-project";
import { raiseFloatingMessages } from "../ui/floating-messages";
import { BinIcon } from "../ui/icons";
import type { Project } from "./projects";

// "bin" puts a signed-in account's project in the Bin; "permanent" removes a
// binned one at once; "browser" removes a signed-out project, which has no
// Bin to go to.
export type DeleteMode = "bin" | "permanent" | "browser";

export function DeleteProjectDialog({
  project,
  imageCount,
  appointmentCount,
  mode,
  isBusy,
  message,
  onConfirm,
  onCancel,
}: {
  project: Pick<Project, "title" | "tasks">;
  imageCount: number;
  // How many appointments the project has, or null if not known.
  appointmentCount: number | null;
  mode: DeleteMode;
  isBusy: boolean;
  // Why the last try failed, if it did.
  message: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const isPermanent = mode === "permanent";
  // Signed out, a project has no appointments.
  const losses =
    mode === "bin"
      ? []
      : listLosses(project, imageCount, isPermanent ? appointmentCount : 0);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal?.();
    cancelRef.current?.focus();
    raiseFloatingMessages();
    return () => dialog?.close?.();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="delete-dialog"
      aria-labelledby={headingId}
      // Esc cancels through the page, which then removes the dialog, and
      // closes only this window, not a project open behind it.
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) onCancel();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
    >
      <h2 id={headingId}>
        {isPermanent
          ? `Delete “${project.title}” permanently?`
          : `Delete “${project.title}”?`}
      </h2>
      {losses.length > 0 && (
        <>
          <p>You will lose:</p>
          <ul>
            {losses.map((loss) => (
              <li key={loss}>{loss}</li>
            ))}
          </ul>
        </>
      )}
      {mode === "bin" && (
        <p>{describeKeptInBin(project, imageCount, appointmentCount)}</p>
      )}
      {mode === "browser" && (
        <p>
          You are not signed in, so there is no Bin: the project is removed for
          good.
        </p>
      )}
      {isPermanent && <p>This cannot be undone.</p>}
      {message && (
        <p className="delete-dialog-error" role="alert">
          {message}
        </p>
      )}
      <div className="delete-dialog-buttons">
        <button
          ref={cancelRef}
          type="button"
          className="button-secondary delete-dialog-cancel"
          disabled={isBusy}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className="button-delete delete-dialog-confirm"
          disabled={isBusy}
          onClick={onConfirm}
        >
          <BinIcon />
          {isPermanent ? "Delete permanently" : "Delete"}
        </button>
      </div>
    </dialog>
  );
}
