import {
  afterEach,
  beforeEach,
  expect,
  vi,
} from "vitest";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { resetTaskApiMocks } from "./taskApiMocks";

let originalWindowMatchMedia;

export function setupAppTestLifecycle() {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", window.location.pathname);
    resetTaskApiMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    if (originalWindowMatchMedia === undefined) {
      delete window.matchMedia;
    } else {
      window.matchMedia = originalWindowMatchMedia;
    }
    originalWindowMatchMedia = undefined;
  });
}

export function rememberOriginalWindowMatchMedia() {
  originalWindowMatchMedia = window.matchMedia;
}

export function getTaskColumn(title) {
  return screen.getByRole("heading", { name: title }).closest(".task-column");
}

export function createDataTransfer() {
  const transferData = {};
  return {
    setData: vi.fn((type, value) => {
      transferData[type] = value;
    }),
    getData: vi.fn((type) => transferData[type] || ""),
    effectAllowed: "",
    dropEffect: "",
  };
}

export function dragTaskTo(task, destination, options = {}) {
  const dataTransfer = createDataTransfer();
  fireEvent.dragStart(task, { dataTransfer });
  fireEvent.drop(destination, { dataTransfer, ...options });
  return dataTransfer;
}

export async function checkProgressAndReturnToDashboard(user, expected) {
  await user.click(screen.getByRole("link", { name: /Your Progress/ }));

  const progressPage = screen.getByRole("region", { name: "Your Progress" });
  const projectProgress = within(progressPage).getByRole("region", {
    name: "Project Progress",
  });
  const taskOverview = within(progressPage).getByRole("region", {
    name: "Task Overview",
  });

  expect(
    within(projectProgress)
      .getByRole("progressbar", { name: "Overall project completion" })
      .getAttribute("aria-valuenow")
  ).toBe(String(expected.percentage));
  expect(
    within(taskOverview)
      .getByRole("group", { name: "Total Tasks" })
      .textContent
  ).toContain(String(expected.total));
  expect(
    within(taskOverview)
      .getByRole("group", { name: "Completed Tasks" })
      .textContent
  ).toContain(String(expected.completed));
  expect(
    within(taskOverview)
      .getByRole("group", { name: "Pending Tasks" })
      .textContent
  ).toContain(String(expected.pending));
  expect(
    within(taskOverview)
      .getByRole("group", { name: "Overall Completion" })
      .textContent
  ).toContain(`${expected.percentage}%`);

  await user.click(screen.getByRole("link", { name: /Dashboard/ }));
}

export async function userCreateTask(
  user,
  { title, description, label, status, dueDate }
) {
  await user.click(screen.getByRole("button", { name: /add task/i }));
  await user.type(screen.getByLabelText("Task Title *"), title);
  if (description) {
    await user.type(screen.getByLabelText("Description"), description);
  }
  if (label) {
    await user.type(screen.getByLabelText("Label"), label);
  }
  if (status) {
    await user.selectOptions(screen.getByLabelText("Status"), status);
  }
  if (dueDate) {
    fireEvent.change(screen.getByLabelText(/Due date/), {
      target: { value: dueDate },
    });
  }
  await user.click(screen.getByRole("button", { name: "Create Task" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}
