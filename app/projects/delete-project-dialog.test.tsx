import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { DeleteProjectDialog } from "./delete-project-dialog";

// jsdom has no modal dialogs, so they are stood in for.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

const tasks = [
  { id: "a", title: "Tiles", isDone: false, assignee: "unassigned" },
  { id: "b", title: "Grout", isDone: true, assignee: "unassigned" },
  { id: "c", title: "Seal", isDone: false, assignee: "unassigned" },
];

function renderDialog(
  props: Partial<Parameters<typeof DeleteProjectDialog>[0]> = {},
) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <DeleteProjectDialog
      project={{ title: "Bathroom", tasks }}
      imageCount={2}
      appointmentCount={2}
      mode="bin"
      isBusy={false}
      message={null}
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onConfirm, onCancel };
}

describe("the delete window", () => {
  it("names the project and says what the Bin keeps, losing nothing yet", () => {
    renderDialog();
    expect(
      screen.getByRole("heading", { name: "Delete “Bathroom”?" }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Its 3 tasks, 2 images and 2 appointments are kept. You can restore it with them from the Bin for 2 days; after that they are deleted for good, including the appointments in Google Calendar.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("You will lose:")).toBeNull();
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
  });

  it("leaves out what the project does not have", () => {
    renderDialog({
      project: { title: "Empty", tasks: [] },
      imageCount: 0,
      appointmentCount: 0,
      mode: "permanent",
    });
    expect(screen.queryByText("You will lose:")).toBeNull();
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("starts with Cancel focused, and Cancel and Esc do not confirm", () => {
    const { onConfirm, onCancel } = renderDialog();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(document.activeElement).toBe(cancel);
    fireEvent.click(cancel);
    fireEvent(
      screen.getByRole("dialog"),
      new Event("cancel", { cancelable: true }),
    );
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms only on Delete", () => {
    const { onConfirm } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("says signed out there is no Bin and the project is removed for good, with no mention of appointments", () => {
    renderDialog({ mode: "browser" });
    expect(screen.getByText(/there is no Bin/)).toBeTruthy();
    expect(screen.queryByText(/restore it/)).toBeNull();
    expect(screen.queryByText(/Google Calendar/)).toBeNull();
  });

  it("says a permanent delete loses everything, appointments too, and cannot be undone", () => {
    renderDialog({ mode: "permanent" });
    expect(
      screen.getByRole("heading", { name: "Delete “Bathroom” permanently?" }),
    ).toBeTruthy();
    expect(screen.getByText("You will lose:")).toBeTruthy();
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual([
      "3 tasks",
      "2 images",
      "2 appointments, deleted from Google Calendar",
    ]);
    expect(screen.getByText("This cannot be undone.")).toBeTruthy();
    expect(screen.queryByText(/Bin/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Delete permanently" }),
    ).toBeTruthy();
  });

  it("shows why a try failed, and cannot be used while busy", () => {
    renderDialog({ isBusy: true, message: "Not deleted: try again." });
    expect(screen.getByRole("alert").textContent).toBe(
      "Not deleted: try again.",
    );
    expect(
      (screen.getByRole("button", { name: "Delete" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
