import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { createTaskApi, deleteTaskApi, updateTaskApi } from "../test-utils/taskApiMocks";
import {
  setupAppTestLifecycle,
  userCreateTask,
} from "../test-utils/testHelpers";

vi.mock("../api/taskApi", async () => import("../test-utils/taskApiMocks.js"));

describe("task modal and task actions", () => {
  setupAppTestLifecycle();
  it("shows a clear validation message and skips the API for a blank title", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /add task/i }));
    await user.type(screen.getByLabelText("Task Title *"), "   ");
    await user.click(screen.getByRole("button", { name: "Create Task" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Task title is required."
    );
    expect(createTaskApi).not.toHaveBeenCalled();
  });

  it("creates a task in the selected column with the submitted details", async () => {
    const user = userEvent.setup();
    render(<App />);

    await userCreateTask(user, {
      title: "Ship release notes",
      description: "Summarize this release.",
      label: "Release",
      status: "done",
    });

    const doneColumn = screen.getByRole("heading", { name: "Done" }).closest(
      ".task-column"
    );
    expect(
      await within(doneColumn).findByRole("article", {
        name: /Ship release notes, Done/,
      })
    ).toBeTruthy();
    expect(within(doneColumn).getByText("4")).toBeTruthy();
    expect(createTaskApi).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Ship release notes",
        description: "Summarize this release.",
        label: "Release",
        status: "done",
      })
    );
  });

  it("keeps a failed create out of the board and retries without duplicate submits", async () => {
    let resolveCreate;
    createTaskApi
      .mockRejectedValueOnce(new Error("Create failed."))
      .mockImplementationOnce((task) => new Promise((resolve) => {
        resolveCreate = () => resolve({
          ...task,
          id: "created-after-retry",
        });
      }));

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /add task/i }));
    await user.type(screen.getByLabelText("Task Title *"), "Retry this task");
    await user.click(screen.getByRole("button", { name: "Create Task" }));

    const error = await screen.findByRole("alert");
    expect(within(error).getAllByText("Create failed.")).toHaveLength(1);
    expect(screen.getByLabelText("Task Title *").value).toBe("Retry this task");
    expect(screen.getByRole("dialog", { name: "Create New Task" })).toBeTruthy();
    expect(
      screen.queryByRole("article", { name: /Retry this task/ })
    ).toBeNull();

    await user.click(within(error).getByRole("button", { name: "Retry" }));
    const savingButton = await screen.findByRole("button", {
      name: "Saving...",
    });
    expect(savingButton.disabled).toBe(true);
    expect(createTaskApi).toHaveBeenCalledTimes(2);
    await user.click(savingButton);
    expect(createTaskApi).toHaveBeenCalledTimes(2);
    await act(async () => resolveCreate());

    expect(
      await screen.findByRole("article", {
        name: "Retry this task, To Do. Press Enter or Space to move.",
      })
    ).toBeTruthy();
    expect(createTaskApi).toHaveBeenCalledTimes(2);
  });

  it("leaves an edited task unchanged after failure and retries the same task", async () => {
    updateTaskApi
      .mockRejectedValueOnce(new Error("Update failed."))
      .mockImplementationOnce(async (taskId, updates) => ({
        ...updates,
        id: taskId,
      }));

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    await user.click(screen.getByRole("button", { name: "Edit Design landing page" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Task" });
    const title = within(dialog).getByLabelText("Task Title *");
    expect(title.value).toBe("Design landing page");
    await user.clear(title);
    await user.type(title, "Updated after retry");
    await user.click(within(dialog).getByRole("button", { name: "Save Changes" }));

    const error = await screen.findByRole("alert");
    expect(error.textContent).toContain("Update failed.");
    expect(
      screen.getByRole("article", { name: /Design landing page, To Do/ })
    ).toBeTruthy();
    expect(
      screen.queryByRole("article", { name: /Updated after retry/ })
    ).toBeNull();

    await user.click(within(error).getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByRole("article", { name: /Updated after retry, To Do/ })
    ).toBeTruthy();
    expect(updateTaskApi).toHaveBeenCalledTimes(2);
    expect(updateTaskApi.mock.calls[0][0]).toBe(1);
    expect(updateTaskApi.mock.calls[1][0]).toBe(1);
  });

  it("cancels deletion with Escape and restores focus to the delete button", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const deleteButton = screen.getByRole("button", {
      name: "Delete Design landing page",
    });

    await user.click(deleteButton);
    const confirmation = screen.getByRole("alertdialog", {
      name: "Delete task?",
    });
    expect(document.activeElement).toBe(
      within(confirmation).getByRole("button", { name: "Cancel" })
    );

    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(document.activeElement).toBe(
      within(confirmation).getByRole("button", { name: "Confirm Delete" })
    );
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(
      within(confirmation).getByRole("button", { name: "Cancel" })
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(deleteButton);
    expect(deleteTaskApi).not.toHaveBeenCalled();
  });

  it("preserves a task after delete failure and removes it on retry", async () => {
    deleteTaskApi
      .mockRejectedValueOnce(new Error("Delete failed."))
      .mockImplementationOnce(async (taskId) => ({ success: true, id: taskId }));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    await user.click(screen.getByRole("button", { name: "Delete Design landing page" }));
    const confirmation = screen.getByRole("alertdialog", { name: "Delete task?" });
    await user.click(
      within(confirmation).getByRole("button", { name: "Confirm Delete" })
    );

    const error = await screen.findByRole("alert");
    expect(error.textContent).toContain("Delete failed.");
    expect(screen.getByRole("alertdialog", { name: "Delete task?" })).toBeTruthy();
    expect(
      screen.getByRole("article", { name: /Design landing page, To Do/ })
    ).toBeTruthy();

    await user.click(
      within(confirmation).getByRole("button", { name: "Retry Delete" })
    );
    await screen.findByText("Task deleted.");
    await waitFor(() => {
      expect(
        screen.queryByRole("article", { name: /Design landing page, To Do/ })
      ).toBeNull();
    });
    expect(deleteTaskApi).toHaveBeenCalledTimes(2);
    expect(deleteTaskApi).toHaveBeenNthCalledWith(1, 1);
    expect(deleteTaskApi).toHaveBeenNthCalledWith(2, 1);
  });

  it("keeps the task form open and shows a safe message for network failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    createTaskApi.mockRejectedValueOnce(
      new TypeError("Failed to fetch https://api.example.test/token=private")
    );

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /add task/i }));
    await user.type(screen.getByLabelText("Task Title *"), "Network retry task");
    await user.type(screen.getByLabelText("Description"), "Keep these details.");
    await user.click(screen.getByRole("button", { name: "Create Task" }));

    const error = await screen.findByRole("alert");
    expect(
      within(error).getByText(
        "A network error occurred. Check your connection and try again."
      )
    ).toBeTruthy();
    expect(error.textContent).not.toContain("api.example.test");
    expect(screen.getByLabelText("Task Title *").value).toBe("Network retry task");
    expect(screen.getByLabelText("Description").value).toBe("Keep these details.");
    expect(screen.getByRole("dialog", { name: "Create New Task" })).toBeTruthy();
    expect(
      screen.queryByRole("article", { name: /Network retry task/ })
    ).toBeNull();
  });

  it("uses a safe fallback for server errors while preserving edited task details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    updateTaskApi.mockRejectedValueOnce(
      new Error("HTTP 500: database password=private")
    );

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    await user.click(
      screen.getByRole("button", { name: "Edit Design landing page" })
    );
    const title = screen.getByLabelText("Task Title *");
    await user.clear(title);
    await user.type(title, "Update after server error");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    const error = await screen.findByRole("alert");
    expect(error.textContent).toContain("Unable to save changes. Please try again.");
    expect(error.textContent).not.toContain("500");
    expect(error.textContent).not.toContain("private");
    expect(title.value).toBe("Update after server error");
    expect(screen.getByRole("dialog", { name: "Edit Task" })).toBeTruthy();
    expect(
      screen.getByRole("article", { name: /Design landing page, To Do/ })
    ).toBeTruthy();
  });

  it("prevents duplicate deletes and moves focus to the main area after success", async () => {
    let resolveDelete;
    deleteTaskApi.mockImplementationOnce(
      (taskId) =>
        new Promise((resolve) => {
          resolveDelete = () => resolve({ success: true, id: taskId });
        })
    );

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    await user.click(
      screen.getByRole("button", { name: "Delete Design landing page" })
    );
    const confirmation = screen.getByRole("alertdialog", {
      name: "Delete task?",
    });
    await user.click(
      within(confirmation).getByRole("button", { name: "Confirm Delete" })
    );

    const deletingButton = within(confirmation).getByRole("button", {
      name: "Deleting...",
    });
    expect(deletingButton.disabled).toBe(true);
    await user.click(deletingButton);
    expect(deleteTaskApi).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alertdialog", { name: "Delete task?" })).toBeTruthy();

    await act(async () => resolveDelete());
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(deleteTaskApi).toHaveBeenCalledTimes(1);
    expect(deleteTaskApi).toHaveBeenCalledWith(1);
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  it("shows all shared tasks and reflects create, edit, and delete changes", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));

    let myTasksPage = screen.getByRole("region", { name: "My Tasks" });
    expect(
      within(myTasksPage).getByRole("group", { name: "Total Tasks" }).textContent
    ).toContain("10");
    const initialTask = within(myTasksPage).getByRole("article", {
      name: "Design landing page, To Do",
    });
    expect(within(initialTask).getByText("No description provided.")).toBeTruthy();
    expect(within(initialTask).getByText("To Do")).toBeTruthy();
    expect(within(initialTask).getByText("Design")).toBeTruthy();
    expect(within(initialTask).getByText("High")).toBeTruthy();
    expect(initialTask.querySelector("time")?.getAttribute("dateTime")).toMatch(
      /^\d{4}-\d{2}-\d{2}$/
    );

    await userCreateTask(user, {
      title: "Track My Tasks updates",
      description: "Keep this list current.",
    });

    expect(createTaskApi).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Track My Tasks updates",
        description: "Keep this list current.",
        status: "todo",
      })
    );
    await user.click(screen.getByRole("link", { name: /Dashboard/ }));
    expect(
      screen.getByRole("article", {
        name: /Track My Tasks updates, To Do/,
      })
    ).toBeTruthy();
    await user.click(screen.getByRole("link", { name: /My Tasks/ }));
    myTasksPage = screen.getByRole("region", { name: "My Tasks" });

    expect(
      within(myTasksPage).getByRole("group", { name: "Total Tasks" }).textContent
    ).toContain("11");
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Track My Tasks updates, To Do",
      })
    ).toBeTruthy();
    expect(within(myTasksPage).getByText("Keep this list current.")).toBeTruthy();

    await user.click(
      within(myTasksPage).getByRole("button", {
        name: "Edit Track My Tasks updates",
      })
    );
    const editDialog = screen.getByRole("dialog", { name: "Edit Task" });
    const titleInput = screen.getByLabelText("Task Title *");
    await user.clear(titleInput);
    await user.type(titleInput, "Updated My Tasks item");
    await user.selectOptions(within(editDialog).getByLabelText("Status"), "done");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(updateTaskApi).toHaveBeenCalledWith(
      "created-1",
      expect.objectContaining({
        title: "Updated My Tasks item",
        status: "done",
      })
    );
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Updated My Tasks item, Done",
      })
    ).toBeTruthy();

    await user.click(screen.getByRole("link", { name: /Dashboard/ }));
    expect(
      screen.getByRole("article", {
        name: /Updated My Tasks item, Done/,
      })
    ).toBeTruthy();
    await user.click(screen.getByRole("link", { name: /My Tasks/ }));
    myTasksPage = screen.getByRole("region", { name: "My Tasks" });

    await user.click(
      within(myTasksPage).getByRole("button", {
        name: "Delete Updated My Tasks item",
      })
    );
    const cancelConfirmation = screen.getByRole("alertdialog", {
      name: "Delete task?",
    });
    expect(
      within(cancelConfirmation).getByText(/Updated My Tasks item/)
    ).toBeTruthy();
    await user.click(
      within(cancelConfirmation).getByRole("button", { name: "Cancel" })
    );
    expect(deleteTaskApi).not.toHaveBeenCalled();
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Updated My Tasks item, Done",
      })
    ).toBeTruthy();

    await user.click(
      within(myTasksPage).getByRole("button", {
        name: "Delete Updated My Tasks item",
      })
    );
    await user.click(
      within(screen.getByRole("alertdialog", { name: "Delete task?" })).getByRole(
        "button",
        { name: "Confirm Delete" }
      )
    );
    expect(deleteTaskApi).toHaveBeenCalledWith("created-1");
    expect(
      within(myTasksPage).getByRole("group", { name: "Total Tasks" }).textContent
    ).toContain("10");
    expect(
      within(myTasksPage).queryByRole("article", {
        name: "Updated My Tasks item, Done",
      })
    ).toBeNull();
  }, 15_000);
});
