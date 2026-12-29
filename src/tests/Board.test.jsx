import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import initialTasks from "../data/tasks.json";
import { getTasksApi, updateTaskApi } from "../test-utils/taskApiMocks";
import {
  fallbackTasks,
  getTaskApiTestResponse,
  TEST_TASK_STORAGE_KEY,
} from "../test-utils/mockData";
import {
  checkProgressAndReturnToDashboard,
  createDataTransfer,
  dragTaskTo,
  getTaskColumn,
  setupAppTestLifecycle,
  userCreateTask,
} from "../test-utils/testHelpers";

vi.mock("../api/taskApi", async () => import("../test-utils/taskApiMocks.js"));

describe("board behavior", () => {
  setupAppTestLifecycle();
  it("shows an accessible loading skeleton until the initial task request resolves", async () => {
    let resolveTasks;
    getTasksApi.mockReturnValue(
      new Promise((resolve) => {
        resolveTasks = resolve;
      })
    );

    render(<App />);

    expect(screen.getByRole("status", { name: "Loading tasks" })).toBeTruthy();
    expect(document.querySelector(".task-board").getAttribute("aria-busy")).toBe(
      "true"
    );

    await act(async () => resolveTasks(fallbackTasks));

    expect(
      await screen.findByRole("article", { name: /Design landing page, To Do/ })
    ).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Loading tasks" })).toBeNull();
  });

  it("preserves saved tasks after an initial load failure and retries successfully", async () => {
    const savedColumns = [
      {
        id: "todo",
        title: "To Do",
        color: "blue",
        tasks: [
          {
            id: "saved-task",
            title: "Keep my saved task",
            label: "Saved",
            priority: "High",
            status: "todo",
          },
        ],
      },
      { id: "in-progress", title: "In Progress", color: "orange", tasks: [] },
      { id: "done", title: "Done", color: "green", tasks: [] },
    ];
    const serializedColumns = JSON.stringify(savedColumns);
    localStorage.setItem(TEST_TASK_STORAGE_KEY, serializedColumns);
    getTasksApi
      .mockRejectedValueOnce(new Error("Initial load failed."))
      .mockImplementationOnce(async () => getTaskApiTestResponse());

    const user = userEvent.setup();
    render(<App />);

    const error = await screen.findByRole("alert");
    expect(within(error).getAllByText("Initial load failed.")).toHaveLength(1);
    expect(localStorage.getItem(TEST_TASK_STORAGE_KEY)).toBe(serializedColumns);

    await user.click(within(error).getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("article", { name: /Keep my saved task, To Do/ })
    ).toBeTruthy();
    expect(getTasksApi).toHaveBeenCalledTimes(2);
    expect(
      JSON.parse(localStorage.getItem(TEST_TASK_STORAGE_KEY))
        .flatMap((column) => column.tasks)
        .some((task) => task.id === "saved-task")
    ).toBe(true);
  });

  it("uses the API seed of 20 tasks when there is no saved board", async () => {
    getTasksApi.mockResolvedValue(initialTasks);

    render(<App />);

    expect(
      await screen.findByRole("article", { name: /Design landing page, To Do/ })
    ).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(20);
  });

  it("counts tasks across columns and updates after creating and deleting a task", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.queryByRole("heading", { name: "Project Progress" })
    ).toBeNull();
    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 3,
      pending: 7,
      percentage: 30,
    });

    await userCreateTask(user, { title: "Track dashboard count" });

    await checkProgressAndReturnToDashboard(user, {
      total: 11,
      completed: 3,
      pending: 8,
      percentage: 27,
    });

    await user.click(screen.getByRole("button", { name: "Delete Design landing page" }));
    await user.click(
      within(screen.getByRole("alertdialog", { name: "Delete task?" })).getByRole(
        "button",
        { name: "Confirm Delete" }
      )
    );

    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 3,
      pending: 7,
      percentage: 30,
    });
  });

  it("updates the completed count when tasks move into and out of Done", async () => {
    const user = userEvent.setup();
    render(<App />);

    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 3,
      pending: 7,
      percentage: 30,
    });

    let task = screen.getByRole("article", {
      name: /Design landing page, To Do/,
    });
    await user.click(task);
    await user.keyboard("{Enter}{ArrowRight}{Enter}");
    expect(
      document.querySelector(".task-movement-notification").textContent
    ).toContain("Design landing page moved from To Do to In Progress.");
    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 3,
      pending: 7,
      percentage: 30,
    });

    task = screen.getByRole("article", {
      name: /Design landing page, In Progress/,
    });
    await user.click(task);
    await user.keyboard("{Enter}{ArrowRight}{Enter}");
    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 4,
      pending: 6,
      percentage: 40,
    });

    task = screen.getByRole("article", {
      name: /Design landing page, Done/,
    });
    await user.click(task);
    await user.keyboard("{Enter}{ArrowLeft}{Enter}");
    expect(updateTaskApi).toHaveBeenCalledWith(1, { status: "in-progress" });
    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 3,
      pending: 7,
      percentage: 30,
    });

    task = screen.getByRole("article", {
      name: /Design landing page, In Progress/,
    });
    await user.click(task);
    await user.keyboard("{Enter}{ArrowLeft}{Enter}");
    await checkProgressAndReturnToDashboard(user, {
      total: 10,
      completed: 3,
      pending: 7,
      percentage: 30,
    });
  });

  it("reorders tasks within a column without calling the API", async () => {
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const todoColumn = getTaskColumn("To Do");
    const [firstTask] = within(todoColumn).getAllByRole("article");
    const targetTask = within(todoColumn).getByRole("article", {
      name: /Review project requirements/,
    });
    vi.spyOn(targetTask, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 100,
      left: 0,
      right: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    dragTaskTo(firstTask, targetTask, { clientY: 90 });

    const reorderedTasks = within(todoColumn).getAllByRole("article");
    expect(reorderedTasks[0]).toBe(targetTask);
    expect(reorderedTasks[1].getAttribute("aria-label")).toMatch(
      /Design landing page, To Do/
    );
    expect(updateTaskApi).not.toHaveBeenCalled();
  });

  it("supports keyboard reordering and keeps focus on the moved task", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const firstTask = within(getTaskColumn("To Do")).getByRole("article", {
      name: /Design landing page/,
    });

    await user.click(firstTask);
    await user.keyboard("{Enter}{ArrowDown}{Enter}");

    const todoTasks = within(getTaskColumn("To Do")).getAllByRole("article");
    expect(todoTasks[0].getAttribute("aria-label")).toMatch(
      /Review project requirements, To Do/
    );
    expect(todoTasks[1].getAttribute("aria-label")).toMatch(
      /Design landing page, To Do/
    );
    expect(document.activeElement).toBe(todoTasks[1]);
    expect(
      document.querySelector(".task-movement-notification").textContent
    ).toContain("Design landing page moved to position 2 in To Do.");
    expect(updateTaskApi).not.toHaveBeenCalled();
  });

  it("ignores drops for unknown tasks without changing the board", async () => {
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const dataTransfer = createDataTransfer();
    dataTransfer.setData("text/plain", "missing-task");

    fireEvent.drop(getTaskColumn("In Progress"), { dataTransfer });

    expect(
      within(getTaskColumn("To Do")).getAllByRole("article")
    ).toHaveLength(4);
    expect(
      within(getTaskColumn("In Progress")).getAllByRole("article")
    ).toHaveLength(3);
    expect(updateTaskApi).not.toHaveBeenCalled();
  });

  it("moves optimistically and rolls back only the failed task", async () => {
    let rejectFirstMove;
    updateTaskApi
      .mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            rejectFirstMove = reject;
          })
      )
      .mockResolvedValueOnce({ id: 2, status: "done" });

    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const todoColumn = getTaskColumn("To Do");
    const firstTask = within(todoColumn).getByRole("article", {
      name: /Design landing page/,
    });
    const dataTransfer = dragTaskTo(
      firstTask,
      getTaskColumn("In Progress")
    );

    expect(dataTransfer.getData("text/plain")).toBe("1");
    expect(
      within(getTaskColumn("In Progress")).getByRole("article", {
        name: /Design landing page, In Progress/,
      })
    ).toBeTruthy();
    expect(getTaskColumn("In Progress").querySelector(".task-count").textContent)
      .toBe("4");
    expect(getTaskColumn("To Do").querySelector(".task-count").textContent).toBe(
      "3"
    );

    const secondTask = within(getTaskColumn("To Do")).getByRole("article", {
      name: /Review project requirements/,
    });
    dragTaskTo(secondTask, getTaskColumn("Done"));

    await waitFor(() => expect(updateTaskApi).toHaveBeenCalledTimes(2));
    await act(async () => {
      rejectFirstMove(new Error("Move failed."));
      await Promise.resolve();
    });

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Unable to move Design landing page. Move failed."
    );
    expect(
      within(getTaskColumn("To Do")).getAllByRole("article")[0]
        .getAttribute("aria-label")
    ).toMatch(/Design landing page, To Do/);
    expect(
      within(getTaskColumn("Done")).getByRole("article", {
        name: /Review project requirements, Done/,
      })
    ).toBeTruthy();
  });

  it("sequences rapid moves of one task and rolls back to its last saved column", async () => {
    const requests = [];
    updateTaskApi.mockImplementation(
      (taskId, updates) =>
        new Promise((resolve, reject) => {
          requests.push({ taskId, updates, resolve, reject });
        })
    );

    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const firstTask = within(getTaskColumn("To Do")).getByRole("article", {
      name: /Design landing page/,
    });
    dragTaskTo(firstTask, getTaskColumn("In Progress"));
    await waitFor(() => expect(updateTaskApi).toHaveBeenCalledTimes(1));

    const movedTask = within(getTaskColumn("In Progress")).getByRole("article", {
      name: /Design landing page/,
    });
    dragTaskTo(movedTask, getTaskColumn("Done"));

    expect(
      within(getTaskColumn("Done")).getByRole("article", {
        name: /Design landing page, Done/,
      })
    ).toBeTruthy();
    expect(updateTaskApi).toHaveBeenCalledTimes(1);

    await act(async () => {
      requests[0].resolve({ id: requests[0].taskId, ...requests[0].updates });
      await Promise.resolve();
    });
    await waitFor(() => expect(updateTaskApi).toHaveBeenCalledTimes(2));
    expect(requests[1].updates).toEqual({ status: "done" });

    await act(async () => {
      requests[1].reject(new Error("Latest move failed."));
      await Promise.resolve();
    });

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Unable to move Design landing page. Latest move failed."
    );
    expect(
      within(getTaskColumn("In Progress")).getByRole("article", {
        name: /Design landing page, In Progress/,
      })
    ).toBeTruthy();
    expect(
      within(getTaskColumn("To Do").querySelector(".column-tasks")).queryByRole(
        "article",
        { name: /Design landing page/ }
      )
    ).toBeNull();
  });

  it("saves moves for different tasks independently", async () => {
    const requests = [];
    updateTaskApi.mockImplementation(
      (taskId, updates) =>
        new Promise((resolve) => {
          requests.push({ taskId, updates, resolve });
        })
    );

    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });
    const todoColumn = getTaskColumn("To Do");
    dragTaskTo(
      within(todoColumn).getByRole("article", {
        name: /Design landing page/,
      }),
      getTaskColumn("In Progress")
    );
    dragTaskTo(
      within(getTaskColumn("To Do")).getByRole("article", {
        name: /Review project requirements/,
      }),
      getTaskColumn("Done")
    );

    await waitFor(() => expect(updateTaskApi).toHaveBeenCalledTimes(2));
    expect(requests.map((request) => request.taskId).sort()).toEqual(["1", "2"]);

    await act(async () => {
      requests[1].resolve({ id: requests[1].taskId, ...requests[1].updates });
      requests[0].resolve({ id: requests[0].taskId, ...requests[0].updates });
      await Promise.resolve();
    });

    expect(
      within(getTaskColumn("In Progress")).getByRole("article", {
        name: /Design landing page, In Progress/,
      })
    ).toBeTruthy();
    expect(
      within(getTaskColumn("Done")).getByRole("article", {
        name: /Review project requirements, Done/,
      })
    ).toBeTruthy();
  });

  it("rounds the completion percentage to a whole number", async () => {
    localStorage.setItem(
      "taskflow-team-board.columns",
      JSON.stringify([
        { id: "todo", tasks: [{ id: 1, title: "Pending", label: "", priority: "Low" }] },
        { id: "in-progress", tasks: [] },
        {
          id: "done",
          tasks: [
            { id: 2, title: "Done one", label: "", priority: "Low" },
            { id: 3, title: "Done two", label: "", priority: "Low" },
          ],
        },
      ])
    );

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("link", { name: /Your Progress/ }));

    expect(
      screen.getByRole("progressbar", {
        name: "Overall project completion",
      }).getAttribute("aria-valuenow")
    ).toBe("67");
  });

  it("shows zero percent when there are no tasks", async () => {
    localStorage.setItem(
      "taskflow-team-board.columns",
      JSON.stringify([
        { id: "todo", tasks: [] },
        { id: "in-progress", tasks: [] },
        { id: "done", tasks: [] },
      ])
    );

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("link", { name: /Your Progress/ }));

    const progressPage = screen.getByRole("region", { name: "Your Progress" });
    const projectProgress = within(progressPage).getByRole("region", {
      name: "Project Progress",
    });
    const taskOverview = within(progressPage).getByRole("region", {
      name: "Task Overview",
    });
    const progress = within(projectProgress).getByRole("progressbar", {
      name: "Overall project completion",
    });
    const totalTasks = within(taskOverview).getByRole("group", {
      name: "Total Tasks",
    });
    const completedTasks = within(taskOverview).getByRole("group", {
      name: "Completed Tasks",
    });
    const pendingTasks = within(taskOverview).getByRole("group", {
      name: "Pending Tasks",
    });

    expect(progress.getAttribute("aria-valuenow")).toBe("0");
    expect(totalTasks.textContent).toContain("0");
    expect(completedTasks.textContent).toContain("0");
    expect(pendingTasks.textContent).toContain("0");
  });

  it("counts task activity, shows it from the bell, and restores notifications", async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    expect(
      screen.getByRole("button", { name: "Notifications" }).querySelector(
        ".notification-count"
      )
    ).toBeNull();

    await userCreateTask(user, { title: "Notification test task" });

    const task = screen.getByRole("article", {
      name: /Design landing page, To Do/,
    });
    await user.click(task);
    await user.keyboard("{Enter}{ArrowRight}{Enter}");

    const notificationButton = screen.getByRole("button", {
      name: "Notifications, 2 unread",
    });
    expect(notificationButton.querySelector(".notification-count").textContent).toBe(
      "2"
    );

    await user.click(notificationButton);
    const notificationPanel = screen.getByRole("region", {
      name: "Notifications",
    });
    expect(
      within(notificationPanel).getByText(
        "Design landing page moved from To Do to In Progress."
      )
    ).toBeTruthy();
    expect(
      within(notificationPanel).getByText(
        "Task created: Notification test task."
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Notifications" }).querySelector(
        ".notification-count"
      )
    ).toBeNull();
    expect(
      JSON.parse(localStorage.getItem("taskflow-team-board.notifications"))
    ).toHaveLength(2);

    firstRender.unmount();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(
      screen.getByRole("region", { name: "Notifications" }).textContent
    ).toContain("Design landing page moved from To Do to In Progress.");
  });

  it("navigates between Dashboard and My Tasks", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByRole("navigation", { name: "Primary navigation" })
    ).toBeTruthy();
    await user.click(screen.getByRole("link", { name: /Calendar/ }));
    await user.click(screen.getByRole("link", { name: /My Tasks/ }));

    expect(screen.getByRole("heading", { name: "My Tasks" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /My Tasks/ }).getAttribute("aria-current")
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: /Dashboard/ }).getAttribute("aria-current")
    ).toBeNull();

    await user.click(screen.getByRole("link", { name: /Dashboard/ }));
    expect(
      screen.getByRole("link", { name: /Dashboard/ }).getAttribute("aria-current")
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: /My Tasks/ }).getAttribute("aria-current")
    ).toBeNull();
  });

  it("keeps a newer tab snapshot when an earlier optimistic move fails", async () => {
    let rejectMove;
    updateTaskApi.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          rejectMove = reject;
        })
    );
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });

    dragTaskTo(
      screen.getByRole("article", { name: /Design landing page, To Do/ }),
      getTaskColumn("In Progress")
    );
    await waitFor(() => expect(updateTaskApi).toHaveBeenCalledTimes(1));

    const externalColumns = JSON.parse(
      localStorage.getItem("taskflow-team-board.columns")
    );
    const inProgressTasks = externalColumns.find(
      (column) => column.id === "in-progress"
    ).tasks;
    const taskIndex = inProgressTasks.findIndex((task) => task.id === 1);
    const task = inProgressTasks.splice(taskIndex, 1)[0];
    externalColumns.find((column) => column.id === "done").tasks.push({
      ...task,
      title: "Newer external update",
      status: "done",
    });
    const serializedColumns = JSON.stringify(externalColumns);
    localStorage.setItem("taskflow-team-board.columns", serializedColumns);
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "taskflow-team-board.columns",
        newValue: serializedColumns,
        storageArea: localStorage,
      })
    );

    expect(
      screen.getByRole("article", {
        name: /Newer external update, Done/,
      })
    ).toBeTruthy();

    await act(async () => {
      rejectMove(new Error("Earlier move failed."));
      await Promise.resolve();
    });

    expect(
      screen.getByRole("article", {
        name: /Newer external update, Done/,
      })
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opens the task creation guide from Help and returns to the dashboard", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: /Help/ }));

    const helpHeading = screen.getByRole("heading", {
      name: "Help Center",
    });
    expect(document.activeElement).toBe(helpHeading);
    expect(
      screen.getByRole("heading", { name: "How to Create Tasks" })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "How to Edit and Delete Tasks" })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "How to Use Drag and Drop" })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Keyboard Shortcuts" })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "Task Statuses and Priorities",
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("table", {
        name: "Keyboard controls available in TaskFlow",
      })
    ).toBeTruthy();
    expect(
      screen.getByText(/Use the Search tasks field in the top navigation/i)
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Edit a task" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Delete a task" })).toBeTruthy();
    expect(
      screen.getByText(
        "Required. Keep it under 100 characters and make the action clear."
      )
    ).toBeTruthy();
    expect(screen.getByText(/free text/i)).toBeTruthy();
    expect(screen.getByText(/Status is not selected in the creation form/i)).toBeTruthy();
    expect(screen.getByText(/choose Delete to remove the task or Cancel to keep it/i)).toBeTruthy();
    expect(screen.getByText(/Deletion has no undo in this app/i)).toBeTruthy();
    expect(screen.getByText(/If a drop is not accepted, the task stays where it was/i)).toBeTruthy();
    expect(screen.getByText(/Reorder tasks in a column/i)).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: "Return to Dashboard" })
    );

    expect(screen.getByRole("heading", { name: "My Tasks" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /add task/i })).toBeTruthy();
  });

  it("searches FAQ questions and expands or collapses answers", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("link", { name: /Help/ }));

    const faqHeading = screen.getByRole("heading", {
      name: "Frequently Asked Questions (FAQs)",
    });
    expect(faqHeading).toBeTruthy();

    const search = screen.getByRole("searchbox", { name: "Search FAQs" });
    await user.type(search, "priorities");

    const priorityQuestion = screen.getByRole("button", {
      name: /What are task priorities/,
    });
    expect(priorityQuestion.getAttribute("aria-expanded")).toBe("false");
    expect(
      screen.queryByRole("button", { name: /How do I create a new task/ })
    ).toBeNull();

    await user.click(priorityQuestion);
    expect(priorityQuestion.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/High means the task needs attention first/i)).toBeTruthy();

    await user.click(priorityQuestion);
    expect(priorityQuestion.getAttribute("aria-expanded")).toBe("false");
  });

  it("validates, saves, and restores profile information", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<App />);
    await user.click(screen.getByRole("link", { name: /Settings/ }));

    let profileSection = screen.getByRole("region", {
      name: "Profile Information",
    });
    expect(
      within(profileSection).getByRole("heading", { name: "Weynshet" })
    ).toBeTruthy();
    expect(within(profileSection).getByText("Email not provided")).toBeTruthy();
    expect(
      within(profileSection).getByRole("img", {
        name: "WK profile initials",
      })
    ).toBeTruthy();

    await user.click(
      within(profileSection).getByRole("button", { name: "Edit Profile" })
    );
    await user.clear(screen.getByLabelText(/Full Name/));
    await user.type(screen.getByLabelText(/Email Address/), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    const validationAlert = screen.getByRole("alert");
    expect(validationAlert.textContent).toContain("Enter your full name.");
    expect(validationAlert.textContent).toContain("Enter a valid email address");
    expect(localStorage.getItem("taskflow-team-board.profile")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    profileSection = screen.getByRole("region", {
      name: "Profile Information",
    });
    expect(
      within(profileSection).getByRole("heading", { name: "Weynshet" })
    ).toBeTruthy();

    await user.click(
      within(profileSection).getByRole("button", { name: "Edit Profile" })
    );
    await user.clear(screen.getByLabelText(/Full Name/));
    await user.type(screen.getByLabelText(/Full Name/), "Ada Lovelace");
    await user.type(screen.getByLabelText(/Email Address/), "ada@example.com");
    await user.clear(screen.getByLabelText(/Avatar Initials/));
    await user.type(screen.getByLabelText(/Avatar Initials/), "AL");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    profileSection = screen.getByRole("region", {
      name: "Profile Information",
    });
    expect(
      within(profileSection).getByRole("heading", { name: "Ada Lovelace" })
    ).toBeTruthy();
    expect(
      within(profileSection).getByText("ada@example.com")
    ).toBeTruthy();
    expect(container.querySelector(".sidebar-profile")).toBeNull();
    expect(
      container.querySelector(".header-profile .profile-avatar").textContent
    ).toContain("AL");
    expect(
      JSON.parse(localStorage.getItem("taskflow-team-board.profile"))
    ).toMatchObject({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      initials: "AL",
    });

    unmount();
    render(<App />);
    await user.click(screen.getByRole("link", { name: /Settings/ }));
    profileSection = screen.getByRole("region", {
      name: "Profile Information",
    });
    expect(
      within(profileSection).getByRole("heading", { name: "Ada Lovelace" })
    ).toBeTruthy();
  });
});
