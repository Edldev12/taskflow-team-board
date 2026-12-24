import { describe, expect, it } from "vitest";
import {
  getTaskMovementAnnouncement,
  getTaskPosition,
  moveTaskToPosition,
  normalizeTaskColumns,
  taskColumns,
  taskListToColumns,
} from "../utils/taskBoard";

const task = (id, title, extra = {}) => ({
  id,
  title,
  label: "Testing",
  priority: "Medium",
  dueDate: "2026-12-24",
  ...extra,
});

const columnsWith = (todoTasks = [], inProgressTasks = [], doneTasks = []) =>
  taskColumns.map((column) => ({
    ...column,
    tasks: {
      todo: todoTasks,
      "in-progress": inProgressTasks,
      done: doneTasks,
    }[column.id],
  }));

describe("taskBoard", () => {
  describe("normalizeTaskColumns", () => {
    it("restores task fields and order while setting each task status", () => {
      const first = task(1, "First", { description: "Keep this" });
      const second = task(2, "Second", { custom: true });
      const input = columnsWith([first, second], [task(3, "Third")]);

      const result = normalizeTaskColumns(input);

      expect(result.map((column) => column.id)).toEqual([
        "todo",
        "in-progress",
        "done",
      ]);
      expect(result[0].tasks).toEqual([
        { ...first, status: "todo" },
        { ...second, status: "todo" },
      ]);
      expect(result[1].tasks[0]).toEqual({
        ...task(3, "Third"),
        status: "in-progress",
      });
      expect(result[2].tasks).toEqual([]);
    });

    it("accepts empty task arrays and rejects missing or invalid columns", () => {
      expect(normalizeTaskColumns(columnsWith()).map((column) => column.tasks))
        .toEqual([[], [], []]);
      expect(() => normalizeTaskColumns(null)).toThrow(
        "Saved task columns are not a list."
      );
      expect(() => normalizeTaskColumns([{ id: "todo", tasks: [] }])).toThrow(
        'Saved tasks for "in-progress" are invalid.'
      );
      expect(() =>
        normalizeTaskColumns(
          columnsWith([task(1, "Missing required label", { label: undefined })])
        )
      ).toThrow('A saved task in "todo" is invalid.');
    });

    it("rejects duplicate IDs within and across columns", () => {
      expect(() =>
        normalizeTaskColumns(
          columnsWith([task(1, "One"), task(1, "Repeated")])
        )
      ).toThrow('Saved task ID "1" appears more than once.');
      expect(() =>
        normalizeTaskColumns(columnsWith([task(1, "One")], [task("1", "Also one")]))
      ).toThrow('Saved task ID "1" appears more than once.');
      expect(normalizeTaskColumns(columnsWith([task(1, "One")], [task(2, "Two")]))[1]
        .tasks[0].id).toBe(2);
    });
  });

  describe("taskListToColumns", () => {
    it("groups tasks by status, defaults missing status to todo, and preserves order", () => {
      const result = taskListToColumns([
        task(2, "In progress", { status: "in-progress" }),
        task(1, "Default status"),
        task(3, "Also todo", { status: "todo" }),
      ]);

      expect(result[0].tasks.map(({ id, status }) => [id, status])).toEqual([
        [1, "todo"],
        [3, "todo"],
      ]);
      expect(result[1].tasks.map(({ id, status }) => [id, status])).toEqual([
        [2, "in-progress"],
      ]);
      expect(result[2].tasks).toEqual([]);
      expect(() => taskListToColumns({})).toThrow(
        "The task response is not a list."
      );
      expect(() => taskListToColumns([task(4, "Unknown", { status: "blocked" })]))
        .toThrow('Task status "blocked" is not available.');
    });
  });

  describe("task positions and movement", () => {
    it("finds positions by stringified ID and returns null for an unknown task", () => {
      const columns = columnsWith([task(1, "One"), task(2, "Two")]);

      expect(getTaskPosition(columns, "2")).toEqual({ columnId: "todo", index: 1 });
      expect(getTaskPosition(columns, 9)).toBeNull();
    });

    it("reorders within a column without mutating the input", () => {
      const columns = columnsWith([task(1, "One"), task(2, "Two"), task(3, "Three")]);
      const snapshot = structuredClone(columns);

      const result = moveTaskToPosition(columns, 1, "todo", 2);

      expect(result[0].tasks.map(({ id }) => id)).toEqual([2, 3, 1]);
      expect(result).not.toBe(columns);
      expect(columns).toEqual(snapshot);
    });

    it("moves between columns at the requested position and updates status immutably", () => {
      const columns = columnsWith(
        [task(1, "Move me"), task(2, "Stay")],
        [task(3, "Existing")]
      );
      const snapshot = structuredClone(columns);

      const result = moveTaskToPosition(columns, 1, "in-progress", 0);

      expect(result[0].tasks.map(({ id }) => id)).toEqual([2]);
      expect(result[1].tasks.map(({ id, status }) => [id, status])).toEqual([
        [1, "in-progress"],
        [3, undefined],
      ]);
      expect(result[1].tasks[0]).not.toBe(columns[0].tasks[0]);
      expect(columns).toEqual(snapshot);
    });

    it("clamps insertion positions and appends when the position is not finite", () => {
      const columns = columnsWith([task(1, "One"), task(2, "Two")]);

      expect(moveTaskToPosition(columns, 1, "todo", -4)[0].tasks.map(({ id }) => id))
        .toEqual([1, 2]);
      expect(moveTaskToPosition(columns, 1, "todo", 99)[0].tasks.map(({ id }) => id))
        .toEqual([2, 1]);
      expect(moveTaskToPosition(columns, 1, "todo", Number.NaN)[0].tasks.map(({ id }) => id))
        .toEqual([2, 1]);
    });

    it("returns the original columns for missing tasks, missing destinations, or no-op moves", () => {
      const columns = columnsWith([task(1, "One"), task(2, "Two")]);

      expect(moveTaskToPosition(columns, 99, "todo", 0)).toBe(columns);
      expect(moveTaskToPosition(columns, 1, "missing", 0)).toBe(columns);
      expect(moveTaskToPosition(columns, 1, "todo", 0)).toBe(columns);
    });
  });

  describe("movement announcements", () => {
    it("announces a move between columns with the exact column titles", () => {
      const previous = columnsWith([task(1, "Write tests")]);
      const next = moveTaskToPosition(previous, 1, "in-progress", 0);

      expect(getTaskMovementAnnouncement(previous, next, 1)).toBe(
        "Write tests moved from To Do to In Progress."
      );
    });

    it("announces a changed position within a column and stays silent for no change", () => {
      const previous = columnsWith([task(1, "Write tests"), task(2, "Other")]);
      const next = moveTaskToPosition(previous, 1, "todo", 1);

      expect(getTaskMovementAnnouncement(previous, next, 1)).toBe(
        "Write tests moved to position 2 in To Do."
      );
      expect(getTaskMovementAnnouncement(previous, previous, 1)).toBe("");
    });

    it("returns an empty message when the task is absent from either board", () => {
      const previous = columnsWith([task(1, "Write tests")]);
      const missing = columnsWith();

      expect(getTaskMovementAnnouncement(previous, missing, 1)).toBe("");
      expect(getTaskMovementAnnouncement(missing, previous, 1)).toBe("");
    });
  });
});
