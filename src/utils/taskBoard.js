import { assignMissingDueDates, isValidDueDate } from "./taskDates";

export const taskColumns = [
  {
    id: "todo",
    title: "To Do",
    color: "blue",
    tasks: [],
  },
  {
    id: "in-progress",
    title: "In Progress",
    color: "orange",
    tasks: [],
  },
  {
    id: "done",
    title: "Done",
    color: "green",
    tasks: [],
  },
];

export function normalizeTaskColumns(parsedColumns) {
  if (!Array.isArray(parsedColumns)) {
    throw new Error("Saved task columns are not a list.");
  }

  const restoredColumns = taskColumns.map((column) => {
    const savedColumn = parsedColumns.find((item) => item?.id === column.id);

    if (!savedColumn || !Array.isArray(savedColumn.tasks)) {
      throw new Error(`Saved tasks for "${column.id}" are invalid.`);
    }

    return {
      ...column,
      tasks: savedColumn.tasks.map((task) => {
        if (
          !task ||
          (typeof task.id !== "string" && typeof task.id !== "number") ||
          typeof task.title !== "string" ||
          typeof task.label !== "string" ||
          typeof task.priority !== "string" ||
          (task.dueDate != null &&
            task.dueDate !== "" &&
            !isValidDueDate(task.dueDate))
        ) {
          throw new Error(`A saved task in "${column.id}" is invalid.`);
        }

        return {
          ...task,
          dueDate: task.dueDate ?? "",
          status: column.id,
        };
      }),
    };
  });

  const taskIds = new Set();
  for (const column of restoredColumns) {
    for (const task of column.tasks) {
      const taskId = String(task.id);
      if (taskIds.has(taskId)) {
        throw new Error(`Saved task ID "${taskId}" appears more than once.`);
      }
      taskIds.add(taskId);
    }
  }

  return assignMissingDueDates(restoredColumns);
}

export function taskListToColumns(tasks) {
  if (!Array.isArray(tasks)) {
    throw new Error("The task response is not a list.");
  }

  const columns = taskColumns.map((column) => ({ ...column, tasks: [] }));
  for (const task of tasks) {
    const status = task.status || "todo";
    const column = columns.find((item) => item.id === status);
    if (!column) {
      throw new Error(`Task status "${status}" is not available.`);
    }
    column.tasks.push({ ...task, status: column.id });
  }

  return normalizeTaskColumns(columns);
}

export function getTaskPosition(columns, taskId) {
  const column = columns.find((item) =>
    item.tasks.some((task) => String(task.id) === String(taskId))
  );
  if (!column) return null;

  return {
    columnId: column.id,
    index: column.tasks.findIndex(
      (task) => String(task.id) === String(taskId)
    ),
  };
}

export function moveTaskToPosition(
  previousColumns,
  taskId,
  destinationColumnId,
  insertionIndex
) {
  const sourceColumnIndex = previousColumns.findIndex((column) =>
    column.tasks.some((task) => String(task.id) === String(taskId))
  );
  const destinationColumnIndex = previousColumns.findIndex(
    (column) => column.id === destinationColumnId
  );

  if (sourceColumnIndex === -1 || destinationColumnIndex === -1) {
    return previousColumns;
  }

  const task = previousColumns[sourceColumnIndex].tasks.find(
    (item) => String(item.id) === String(taskId)
  );
  const taskIdString = String(taskId);
  const nextTaskLists = previousColumns.map((column) =>
    column.tasks.filter((item) => String(item.id) !== taskIdString)
  );
  const destinationColumn = previousColumns[destinationColumnIndex];
  const destinationTasks = nextTaskLists[destinationColumnIndex];
  const requestedPosition = Number.isFinite(insertionIndex)
    ? Math.trunc(insertionIndex)
    : destinationTasks.length;
  const position = Math.max(
    0,
    Math.min(requestedPosition, destinationTasks.length)
  );
  const movedTask =
    sourceColumnIndex === destinationColumnIndex
      ? task
      : { ...task, status: destinationColumn.id };
  destinationTasks.splice(position, 0, movedTask);

  const isUnchanged = previousColumns.every((column, columnIndex) => {
    const nextTasks = nextTaskLists[columnIndex];
    return (
      column.tasks.length === nextTasks.length &&
      column.tasks.every((item, index) => item === nextTasks[index])
    );
  });
  if (isUnchanged) return previousColumns;

  return previousColumns.map((column, columnIndex) => {
    const nextTasks = nextTaskLists[columnIndex];
    const tasksUnchanged =
      column.tasks.length === nextTasks.length &&
      column.tasks.every((item, index) => item === nextTasks[index]);
    return tasksUnchanged ? column : { ...column, tasks: nextTasks };
  });
}

export function getTaskMovementAnnouncement(
  previousColumns,
  nextColumns,
  taskId
) {
  const sourceColumn = previousColumns.find((column) =>
    column.tasks.some((task) => String(task.id) === String(taskId))
  );
  const destinationColumn = nextColumns.find((column) =>
    column.tasks.some((task) => String(task.id) === String(taskId))
  );
  if (!sourceColumn || !destinationColumn) return "";

  const task = sourceColumn.tasks.find(
    (item) => String(item.id) === String(taskId)
  );
  if (sourceColumn.id !== destinationColumn.id) {
    return `${task.title} moved from ${sourceColumn.title} to ${destinationColumn.title}.`;
  }

  const previousPosition = sourceColumn.tasks.findIndex(
    (item) => String(item.id) === String(taskId)
  );
  const newPosition = destinationColumn.tasks.findIndex(
    (item) => String(item.id) === String(taskId)
  );
  if (previousPosition === newPosition) return "";

  return `${task.title} moved to position ${newPosition + 1} in ${destinationColumn.title}.`;
}
