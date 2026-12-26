import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { deleteTaskApi, updateTaskApi } from "../test-utils/taskApiMocks";
import {
  setupAppTestLifecycle,
  userCreateTask,
} from "../test-utils/testHelpers";

vi.mock("../api/taskApi", async () => import("../test-utils/taskApiMocks.js"));

describe("calendar behavior", () => {
  setupAppTestLifecycle();
  it("opens a responsive monthly calendar from the sidebar and navigates months", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: /Calendar/ }));

    const calendarPage = screen.getByRole("region", { name: "Calendar" });
    const calendarLink = screen.getByRole("link", { name: /Calendar/ });
    expect(calendarLink.getAttribute("aria-current")).toBe("page");
    expect(within(calendarPage).getByRole("heading", { name: "Calendar" })).toBeTruthy();

    const today = new Date();
    const expectedMonth = new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
    }).format(today);
    let calendarTable = within(calendarPage).getByRole("table", {
      name: `${expectedMonth} calendar`,
    });
    expect(
      within(calendarTable).getAllByRole("columnheader").map((header) =>
        header.getAttribute("aria-label")
      )
    ).toEqual([
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ]);

    const dateCells = within(calendarTable).getAllByRole("cell");
    expect(dateCells).toHaveLength(42);
    const firstVisibleDate = new Date(
      `${dateCells[0].querySelector("time").dateTime}T12:00:00`
    );
    expect(firstVisibleDate.getDay()).toBe(0);
    const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const firstOfMonthIndex = dateCells.findIndex(
      (cell) => cell.querySelector("time").dateTime ===
        `${firstOfMonth.getFullYear()}-${String(firstOfMonth.getMonth() + 1).padStart(2, "0")}-01`
    );
    expect(firstOfMonthIndex % 7).toBe(firstOfMonth.getDay());
    const highlightedToday = dateCells.filter(
      (cell) => cell.getAttribute("aria-current") === "date"
    );
    expect(highlightedToday).toHaveLength(1);
    expect(highlightedToday[0].querySelector("time").dateTime).toBe(
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
    );

    const formatMonthLabel = (date) =>
      new Intl.DateTimeFormat(undefined, {
        month: "long",
        year: "numeric",
      }).format(date);
    for (let monthIndex = today.getMonth(); monthIndex < 11; monthIndex += 1) {
      await user.click(screen.getByRole("button", { name: "Next month" }));
    }

    const december = new Date(today.getFullYear(), 11, 1);
    let decemberTable = screen.getByRole("table", {
      name: `${formatMonthLabel(december)} calendar`,
    });
    expect(within(decemberTable).getAllByRole("cell")).toHaveLength(42);

    await user.click(screen.getByRole("button", { name: "Next month" }));
    const january = new Date(today.getFullYear() + 1, 0, 1);
    const januaryTable = screen.getByRole("table", {
      name: `${formatMonthLabel(january)} calendar`,
    });
    const januaryCells = within(januaryTable).getAllByRole("cell");
    const januaryDates = januaryCells.map(
      (cell) => cell.querySelector("time").dateTime
    );
    expect(januaryCells).toHaveLength(42);
    expect(new Set(januaryDates).size).toBe(42);
    const januaryFirstIndex = januaryDates.indexOf(
      `${january.getFullYear()}-01-01`
    );
    expect(januaryFirstIndex % 7).toBe(january.getDay());

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    decemberTable = screen.getByRole("table", {
      name: `${formatMonthLabel(december)} calendar`,
    });
    expect(decemberTable).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Today" }));
    const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    expect(
      screen.getByRole("table", {
        name: `${formatMonthLabel(currentMonth)} calendar`,
      })
    ).toBeTruthy();

    const followingMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const followingMonthLabel = new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
    }).format(followingMonth);
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(
      screen.getByRole("table", {
        name: `${followingMonthLabel} calendar`,
      })
    ).toBeTruthy();
  });

  it("synchronizes validated storage changes across Board, My Tasks, and Calendar", async () => {
    const user = userEvent.setup();
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const firstRender = render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });

    const columns = JSON.parse(
      localStorage.getItem("taskflow-team-board.columns")
    );
    const task = columns.find((column) => column.id === "todo").tasks.shift();
    const today = new Date();
    const dueDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    columns.find((column) => column.id === "done").tasks.push({
      ...task,
      title: "Updated from another tab",
      status: "done",
      dueDate,
    });
    const serializedColumns = JSON.stringify(columns);

    localStorage.setItem("taskflow-team-board.columns", serializedColumns);
    setItemSpy.mockClear();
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
        name: /Updated from another tab, Done/,
      })
    ).toBeTruthy();
    expect(setItemSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));
    expect(
      screen.getByRole("article", { name: "Updated from another tab, Done" })
    ).toBeTruthy();

    await user.click(screen.getByRole("link", { name: /Calendar/ }));
    const calendarTable = screen.getByRole("table", {
      name: new Intl.DateTimeFormat(undefined, {
        month: "long",
        year: "numeric",
      }).format(today) + " calendar",
    });
    const accessibleDate = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(today);
    const todayCell = within(calendarTable).getByRole("cell", {
      name: accessibleDate,
    });
    await user.click(
      within(todayCell).getByRole("button", {
        name: new RegExp(`^Select ${accessibleDate}`),
      })
    );
    const selectedDay = screen.getByRole("region", {
      name: `Tasks for ${accessibleDate}`,
    });
    expect(
      within(selectedDay).getByRole("button", {
        name: `Updated from another tab, Done, High priority, due ${dueDate}. View task details`,
      })
    ).toBeTruthy();

    const updatedColumns = JSON.parse(
      localStorage.getItem("taskflow-team-board.columns")
    );
    expect(
      updatedColumns
        .flatMap((column) => column.tasks)
        .find((item) => item.title === "Updated from another tab").dueDate
    ).toBe(dueDate);

    const staleColumns = JSON.parse(serializedColumns);
    staleColumns.find((column) => column.id === "done").tasks[0].title =
      "Older tab snapshot";
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "taskflow-team-board.columns",
        newValue: JSON.stringify(staleColumns),
      })
    );
    expect(
      within(selectedDay).getByRole("button", {
        name: new RegExp("^Updated from another tab, Done"),
      })
    ).toBeTruthy();
    await user.click(screen.getByRole("link", { name: /Dashboard/ }));
    expect(
      screen.getByRole("article", { name: /Set up React project, Done/ })
    ).toBeTruthy();

    firstRender.unmount();
    render(<App />);
    expect(
      await screen.findByRole("article", {
        name: /Updated from another tab, Done/,
      })
    ).toBeTruthy();

    const invalidColumns = [...updatedColumns];
    invalidColumns[0] = {
      ...invalidColumns[0],
      tasks: [...invalidColumns[0].tasks, updatedColumns[2].tasks[0]],
    };
    const invalidSerializedColumns = JSON.stringify(invalidColumns);
    vi.spyOn(console, "error").mockImplementation(() => { });
    localStorage.setItem(
      "taskflow-team-board.columns",
      invalidSerializedColumns
    );
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "taskflow-team-board.columns",
        newValue: invalidSerializedColumns,
      })
    );

    expect(
      screen.getByRole("article", {
        name: /Updated from another tab, Done/,
      })
    ).toBeTruthy();
    expect(
      JSON.parse(localStorage.getItem("taskflow-team-board.columns"))
    ).toEqual(updatedColumns);
  });

  it("reflects board moves and deletions in My Tasks and Calendar", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("article", { name: /Design landing page, To Do/ });

    const storedColumns = JSON.parse(
      localStorage.getItem("taskflow-team-board.columns")
    );
    const task = storedColumns[0].tasks.find((item) => item.id === 1);
    const [year, month, day] = task.dueDate.split("-").map(Number);
    const dueDateLabel = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(new Date(year, month - 1, day));
    const taskCard = screen.getByRole("article", {
      name: /Design landing page, To Do/,
    });

    await user.click(taskCard);
    await user.keyboard("{Enter}{ArrowRight}{ArrowRight}{Enter}");
    expect(updateTaskApi).toHaveBeenCalledWith(1, { status: "done" });

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));
    const myTasksPage = screen.getByRole("region", { name: "My Tasks" });
    expect(
      within(myTasksPage).getByRole("article", {
        name: "Design landing page, Done",
      })
    ).toBeTruthy();

    await user.click(screen.getByRole("link", { name: /Calendar/ }));
    const calendarTable = screen.getByRole("table");
    const dueDateCell = within(calendarTable).getByRole("cell", {
      name: dueDateLabel,
    });
    await user.click(
      within(dueDateCell).getByRole("button", {
        name: new RegExp(`^Select ${dueDateLabel}`),
      })
    );
    let selectedDay = screen.getByRole("region", {
      name: `Tasks for ${dueDateLabel}`,
    });
    expect(
      within(selectedDay).getByRole("button", {
        name: new RegExp("^Design landing page, Done"),
      })
    ).toBeTruthy();

    await user.click(screen.getByRole("link", { name: /My Tasks/ }));
    await user.click(
      screen.getByRole("button", { name: "Delete Design landing page" })
    );
    await user.click(
      within(screen.getByRole("alertdialog", { name: "Delete task?" })).getByRole(
        "button",
        { name: "Confirm Delete" }
      )
    );
    expect(deleteTaskApi).toHaveBeenCalledWith(1);
    expect(
      screen.queryByRole("article", { name: "Design landing page, Done" })
    ).toBeNull();

    await user.click(screen.getByRole("link", { name: /Calendar/ }));
    const refreshedCalendarTable = screen.getByRole("table");
    const refreshedDueDateCell = within(refreshedCalendarTable).getByRole(
      "cell",
      { name: dueDateLabel }
    );
    await user.click(
      within(refreshedDueDateCell).getByRole("button", {
        name: new RegExp(`^Select ${dueDateLabel}`),
      })
    );
    selectedDay = screen.getByRole("region", {
      name: `Tasks for ${dueDateLabel}`,
    });
    expect(
      within(selectedDay).queryByRole("button", {
        name: new RegExp("^Design landing page, Done"),
      })
    ).toBeNull();
  });

  it("assigns missing due dates by status and displays tasks on their saved dates", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 14, 12, 0, 0));

    const user = userEvent.setup();
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const firstDueDate = `${year}-${month}-15`;
    const updatedDueDate = `${year}-${month}-16`;
    const dateLabel = (day) =>
      new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(new Date(year, now.getMonth(), day));

    const { unmount } = render(<App />);
    await userCreateTask(user, { title: "Due task one", dueDate: firstDueDate });
    await userCreateTask(user, { title: "Due task two", dueDate: firstDueDate });
    await userCreateTask(user, { title: "Due task three", dueDate: firstDueDate });
    await userCreateTask(user, { title: "Automatically dated task", dueDate: "" });
    await user.click(screen.getByRole("link", { name: /Calendar/ }));

    const calendarTable = screen.getByRole("table", {
      name: `${new Intl.DateTimeFormat(undefined, {
        month: "long",
        year: "numeric",
      }).format(now)} calendar`,
    });
    const firstDateCell = within(calendarTable).getByRole("cell", {
      name: dateLabel(15),
    });
    expect(within(firstDateCell).getByText("Due task one")).toBeTruthy();
    expect(within(firstDateCell).queryByText("Due task two")).toBeNull();
    expect(within(firstDateCell).queryByText("Due task three")).toBeNull();
    const showMoreButton = within(firstDateCell).getByRole("button", {
      name: `Show 3 more tasks for ${dateLabel(15)}`,
    });
    expect(showMoreButton.getAttribute("aria-expanded")).toBe("false");
    expect(
      firstDateCell.querySelector(".calendar-task--todo .calendar-task-priority--medium")
    ).toBeTruthy();

    await user.click(showMoreButton);
    let selectedDayPanel = screen.getByRole("region", {
      name: `Tasks for ${dateLabel(15)}`,
    });
    expect(showMoreButton.getAttribute("aria-expanded")).toBe("true");
    expect(within(selectedDayPanel).getByText("Due task three")).toBeTruthy();
    await user.click(
      within(selectedDayPanel).getByRole("button", {
        name: "Close selected date",
      })
    );

    await user.click(
      within(firstDateCell).getByRole("button", {
        name: new RegExp(`Select ${dateLabel(15)}`),
      })
    );
    selectedDayPanel = screen.getByRole("region", {
      name: `Tasks for ${dateLabel(15)}`,
    });
    expect(within(selectedDayPanel).getByText("Due task one")).toBeTruthy();
    expect(within(selectedDayPanel).getByText("Due task two")).toBeTruthy();
    expect(within(selectedDayPanel).getByText("Due task three")).toBeTruthy();
    const storedColumnsBeforeEdit = JSON.parse(
      localStorage.getItem("taskflow-team-board.columns")
    );
    const allStoredTasks = storedColumnsBeforeEdit.flatMap(
      (column) => column.tasks
    );
    expect(allStoredTasks.every((task) => /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate))).toBe(
      true
    );

    const getIsoDate = (date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const expectedInProgressDate = getIsoDate(now);
    const yesterday = new Date(year, now.getMonth(), now.getDate() - 1);
    const expectedDoneDate = getIsoDate(yesterday);
    const todoTomorrow = new Date(year, now.getMonth(), now.getDate() + 1);
    expect(
      allStoredTasks.find((task) => task.title === "Build dashboard interface")
        .dueDate
    ).toBe(expectedInProgressDate);
    expect(
      allStoredTasks.find((task) => task.title === "Set up React project").dueDate
    ).toBe(expectedDoneDate);
    expect(
      allStoredTasks.find((task) => task.title === "Design landing page").dueDate
    ).toBe(getIsoDate(todoTomorrow));

    const automaticallyDatedTask = allStoredTasks.find(
      (task) => task.title === "Automatically dated task"
    );
    const automaticallyDatedDate = new Date(
      `${automaticallyDatedTask.dueDate}T12:00:00`
    );
    const automaticallyDatedDateLabel = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(automaticallyDatedDate);

    const automaticallyDatedCell = within(calendarTable).getByRole("cell", {
      name: automaticallyDatedDateLabel,
    });
    await user.click(
      within(selectedDayPanel).getByRole("button", {
        name: "Close selected date",
      })
    );
    await user.click(
      within(automaticallyDatedCell).getByRole("button", {
        name: new RegExp(`^Select ${automaticallyDatedDateLabel}`),
      })
    );
    expect(
      within(automaticallyDatedCell)
        .getByRole("button", {
          name: new RegExp(`^Select ${automaticallyDatedDateLabel}`),
        })
        .getAttribute("aria-pressed")
    ).toBe("true");
    const automaticallyDatedDayPanel = screen.getByRole("region", {
      name: `Tasks for ${automaticallyDatedDateLabel}`,
    });

    expect(
      within(automaticallyDatedDayPanel).getByText("Automatically dated task")
    ).toBeTruthy();

    await user.click(screen.getByRole("link", { name: /Dashboard/ }));
    await user.click(
      screen.getByRole("button", { name: "Edit Due task one" })
    );
    fireEvent.change(screen.getByLabelText(/Due date/), {
      target: { value: updatedDueDate },
    });
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    const savedColumns = JSON.parse(
      localStorage.getItem("taskflow-team-board.columns")
    );
    const updatedTask = savedColumns
      .flatMap((column) => column.tasks)
      .find((task) => task.title === "Due task one");
    expect(updatedTask.dueDate).toBe(updatedDueDate);

    await user.click(screen.getByRole("link", { name: /Calendar/ }));
    const updatedCell = within(
      screen.getByRole("table", {
        name: `${new Intl.DateTimeFormat(undefined, {
          month: "long",
          year: "numeric",
        }).format(now)} calendar`,
      })
    ).getByRole("cell", { name: dateLabel(16) });
    expect(within(updatedCell).getByText("Due task one")).toBeTruthy();

    const oldCell = within(
      screen.getByRole("table", {
        name: `${new Intl.DateTimeFormat(undefined, {
          month: "long",
          year: "numeric",
        }).format(now)} calendar`,
      })
    ).getByRole("cell", { name: dateLabel(15) });
    expect(within(oldCell).queryByText("Due task one")).toBeNull();

    unmount();
    render(<App />);
    await user.click(screen.getByRole("link", { name: /Calendar/ }));
    const restoredDateCell = within(
      screen.getByRole("table", {
        name: `${new Intl.DateTimeFormat(undefined, {
          month: "long",
          year: "numeric",
        }).format(now)} calendar`,
      })
    ).getByRole("cell", { name: dateLabel(16) });
    expect(within(restoredDateCell).getByText("Due task one")).toBeTruthy();
  }, 15_000);

  it("opens calendar task details, reuses edit, and closes accessibly", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("link", { name: /Calendar/ }));

    await user.click(
      screen.getByRole("button", {
        name: /Design landing page, To Do, High priority.*View task details/,
      })
    );

    let details = screen.getByRole("dialog", {
      name: "Design landing page",
    });
    expect(within(details).getByText("To Do")).toBeTruthy();
    expect(within(details).getByText("High")).toBeTruthy();
    expect(within(details).getByText("Design")).toBeTruthy();
    expect(
      within(details).getByText("No description provided.")
    ).toBeTruthy();
    expect(within(details).getByText("Due date").parentElement.textContent).not
      .toContain("No due date");

    await user.click(
      within(details).getByRole("button", { name: "Edit Task" })
    );
    const editDialog = screen.getByRole("dialog", { name: "Edit Task" });
    const titleInput = within(editDialog).getByLabelText("Task Title *");
    await user.clear(titleInput);
    await user.type(titleInput, "Updated from Calendar");
    await user.click(
      within(editDialog).getByRole("button", { name: "Save Changes" })
    );

    details = screen.getByRole("dialog", {
      name: "Updated from Calendar",
    });
    expect(within(details).getByText("To Do")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Updated from Calendar" })
    ).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: /Updated from Calendar, To Do, High priority.*View task details/,
      })
    );
    fireEvent.mouseDown(
      screen.getByRole("dialog", { name: "Updated from Calendar" })
        .parentElement
    );
    expect(
      screen.queryByRole("dialog", { name: "Updated from Calendar" })
    ).toBeNull();
  });

  it("moves today's highlight when the local date changes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 23, 59, 30));
    render(<App />);
    fireEvent.click(screen.getByRole("link", { name: /Calendar/ }));

    const calendarTable = () =>
      screen.getByRole("table", { name: "November 2026 calendar" });
    const highlightedDate = () =>
      within(calendarTable())
        .getAllByRole("cell")
        .find((cell) => cell.getAttribute("aria-current") === "date");
    expect(highlightedDate().querySelector("time").dateTime).toBe("2026-11-30");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(highlightedDate().querySelector("time").dateTime).toBe("2026-12-01");
  });
});
