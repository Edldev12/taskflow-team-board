import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import {
  setupAppTestLifecycle,
  userCreateTask,
} from "../test-utils/testHelpers";

vi.mock("../api/taskApi", async () => import("../test-utils/taskApiMocks.js"));

describe("task filters", () => {
  setupAppTestLifecycle();
  it("filters My Tasks by status and priority together and clears unmatched filters", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));

    const myTasksPage = screen.getByRole("region", { name: "My Tasks" });
    const statusFilter = within(myTasksPage).getByLabelText("Status");
    const priorityFilter = within(myTasksPage).getByLabelText("Priority");

    expect(
      within(priorityFilter).getAllByRole("option").map((option) => option.value)
    ).toEqual(["all", "Low", "Medium", "High"]);

    await user.selectOptions(statusFilter, "done");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(3);
    expect(within(myTasksPage).getByText("Showing 3 of 10 tasks")).toBeTruthy();
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Set up React project, Done",
      })
    ).toBeTruthy();

    await user.selectOptions(statusFilter, "all");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(10);

    await user.selectOptions(statusFilter, "in-progress");
    await user.selectOptions(priorityFilter, "High");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(2);
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Build dashboard interface, In Progress",
      })
    ).toBeTruthy();
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Develop task components, In Progress",
      })
    ).toBeTruthy();
    expect(within(myTasksPage).getByText("Showing 2 of 10 tasks")).toBeTruthy();

    await user.selectOptions(priorityFilter, "Low");
    expect(
      within(myTasksPage).getByRole("heading", {
        name: "No tasks match these filters",
      })
    ).toBeTruthy();
    expect(within(myTasksPage).getByText("Showing 0 of 10 tasks")).toBeTruthy();

    await user.click(
      within(myTasksPage).getByRole("button", { name: "Clear Filters" })
    );
    expect(statusFilter.value).toBe("all");
    expect(priorityFilter.value).toBe("all");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(10);
  });

  it("filters by label, clears filters, and restores filters from the URL", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));

    const myTasksPage = screen.getByRole("region", { name: "My Tasks" });
    const labelFilter = within(myTasksPage).getByLabelText("Label");
    const statusFilter = within(myTasksPage).getByLabelText("Status");
    const priorityFilter = within(myTasksPage).getByLabelText("Priority");

    await user.selectOptions(labelFilter, "Design");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(2);
    expect(within(myTasksPage).getByText("Showing 2 of 10 tasks")).toBeTruthy();
    expect(window.location.search).toContain("label=Design");
    expect(
      within(myTasksPage).getByRole("group", { name: "Total Tasks" }).textContent
    ).toContain("10");

    await user.click(
      within(myTasksPage).getByRole("button", { name: "Clear Filters" })
    );
    expect(labelFilter.value).toBe("all");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(10);
    expect(window.location.search).toBe("");

    window.history.replaceState(
      window.history.state,
      "",
      "?status=done&label=Planning&priority=Low"
    );
    fireEvent.popState(window);

    expect(statusFilter.value).toBe("done");
    expect(labelFilter.value).toBe("Planning");
    expect(priorityFilter.value).toBe("Low");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(1);
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Create project structure, Done",
      })
    ).toBeTruthy();
  });

  it("searches task titles, descriptions, and labels with filters and updates live", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));

    const myTasksPage = screen.getByRole("region", { name: "My Tasks" });
    const search = screen.getByRole("searchbox", { name: "Search tasks" });
    const statusFilter = within(myTasksPage).getByLabelText("Status");
    const priorityFilter = within(myTasksPage).getByLabelText("Priority");

    await user.type(search, "dEsIgN lAnDiNg");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(1);
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Design landing page, To Do",
      })
    ).toBeTruthy();
    expect(within(myTasksPage).getByText("Showing 1 of 10 tasks")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Clear task search" }));
    expect(search.value).toBe("");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(10);

    await user.type(search, "development");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(2);
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Configure Vite, Done",
      })
    ).toBeTruthy();

    await user.clear(search);
    await user.selectOptions(statusFilter, "todo");
    await user.selectOptions(priorityFilter, "High");
    await user.type(search, "design");
    expect(within(myTasksPage).getAllByRole("article")).toHaveLength(1);

    await user.clear(search);
    await user.type(search, "no matching task");
    await userCreateTask(user, {
      title: "Keyword container",
      description: "Distinctive searchable description",
    });
    expect(
      within(myTasksPage).getByRole("heading", {
        name: "No tasks match your search",
      })
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Clear Filters" }));
    await user.type(search, "DISTINCTIVE SEARCHABLE DESCRIPTION");
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Keyword container, To Do",
      })
    ).toBeTruthy();
    expect(within(myTasksPage).getByText("Showing 1 of 11 tasks")).toBeTruthy();
  }, 15_000);

  it("shows an empty state when all shared task columns are empty", async () => {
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

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));

    const myTasksPage = screen.getByRole("region", { name: "My Tasks" });
    expect(within(myTasksPage).getByRole("heading", { name: "No tasks yet" })).toBeTruthy();
    expect(
      within(myTasksPage).getByRole("group", { name: "Total Tasks" }).textContent
    ).toContain("0");
    expect(within(myTasksPage).queryByRole("article")).toBeNull();
  });
});
