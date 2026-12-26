import { afterEach, beforeEach, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { resetTaskApiMocks } from "./taskApiMocks";

export function setupAppTestLifecycle() {
  let originalWindowMatchMedia;

  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", window.location.pathname);
    originalWindowMatchMedia = window.matchMedia;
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

export async function userCreateTask(user, task) {
  await user.click(screen.getByRole("button", { name: /add task/i }));
  await user.type(screen.getByLabelText("Task Title *"), task.title);
  if (task.description) {
    await user.type(screen.getByLabelText("Description"), task.description);
  }
  if (task.label) {
    await user.type(screen.getByLabelText("Label"), task.label);
  }
  if (task.status) {
    await user.selectOptions(screen.getByLabelText("Status"), task.status);
  }
  await user.click(screen.getByRole("button", { name: "Create Task" }));
}
