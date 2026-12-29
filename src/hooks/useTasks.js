import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createTask as createTaskRequest,
  deleteTask as deleteTaskRequest,
  getTasks as getTasksRequest,
  updateTask as updateTaskRequest,
} from "../api/taskApi";
import {
  TASK_STORAGE_KEY,
  loadTasks,
  saveTasks,
  subscribeToTaskChanges,
} from "../utils/taskStorage";
import {
  taskColumns,
  normalizeTaskColumns,
  taskListToColumns,
  getTaskPosition,
  getTaskMovementAnnouncement,
  moveTaskToPosition,
} from "../utils/taskBoard";
import {
  assignMissingDueDates,
  getStatusBasedDueDate,
} from "../utils/taskDates";

function getUserFacingTaskError(error, fallbackMessage) {
  if (!(error instanceof Error)) return fallbackMessage;

  const detail = error.message.trim();
  if (!detail || detail.length > 200 || /[\r\n]/.test(detail)) {
    return fallbackMessage;
  }
  if (
    /failed to fetch|network error|networkerror|err_network/i.test(detail) ||
    /^load failed\.?$/i.test(detail)
  ) {
    return "A network error occurred. Check your connection and try again.";
  }
  if (
    /\b(?:4\d{2}|5\d{2})\b|http\s*\d{3}|internal server error|service unavailable|gateway timeout|exception|stack trace|password|token|authorization|^(?:type|range|reference)error:/i.test(
      detail
    )
  ) {
    return fallbackMessage;
  }
  return detail;
}

function loadTaskColumns() {
  const savedColumns = loadTasks();
  if (savedColumns === null) {
    return assignMissingDueDates(taskColumns);
  }

  try {
    return normalizeTaskColumns(savedColumns);
  } catch (error) {
    console.error("Unable to restore the saved task board.", error);
    return assignMissingDueDates(taskColumns);
  }
}

export default function useTasks(addNotification) {
  const [columns, setColumns] = useState(loadTaskColumns);
  const [hasLoadedTasks, setHasLoadedTasks] = useState(false);
  const [isInitialTaskLoadPending, setIsInitialTaskLoadPending] =
    useState(true);
  const [initialTaskLoadError, setInitialTaskLoadError] = useState("");
  const [initialTaskLoadAttempt, setInitialTaskLoadAttempt] = useState(0);
  const [defaultTaskDueDate, setDefaultTaskDueDate] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTaskRequestPending, setIsTaskRequestPending] = useState(false);
  const [taskRequestMessage, setTaskRequestMessage] = useState("");
  const [taskApiError, setTaskApiError] = useState("");
  const [taskMoveError, setTaskMoveError] = useState("");
  const [pendingTaskMoveCount, setPendingTaskMoveCount] = useState(0);
  const [taskFeedback, setTaskFeedback] = useState("");
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dropTargetColumnId, setDropTargetColumnId] = useState(null);
  const [dropIndicator, setDropIndicator] = useState(null);
  const [keyboardMove, setKeyboardMove] = useState(null);
  const [taskAnnouncement, setTaskAnnouncement] = useState("");
  const [selectedTask, setSelectedTask] = useState(null);
  const [pendingDeleteTask, setPendingDeleteTask] = useState(null);

  const triggerRef = useRef(null);
  const returnFocusRef = useRef(null);
  const deleteTriggerRef = useRef(null);
  const taskCardRefs = useRef(new Map());
  const pendingKeyboardFocusTaskId = useRef(null);
  const lastTaskAnnouncementRef = useRef(null);
  const taskRequestPendingRef = useRef(false);
  const taskMoveQueuesRef = useRef(new Map());
  const retryTaskRequestRef = useRef(null);
  const columnsRef = useRef(columns);

  const taskStats = useMemo(() => {
    const counts = columns.reduce(
      (stats, column) => {
        stats.total += column.tasks.length;
        if (column.id === "done") stats.completed += column.tasks.length;
        return stats;
      },
      { total: 0, completed: 0 }
    );
    return {
      ...counts,
      pending: counts.total - counts.completed,
      completionPercentage:
        counts.total === 0
          ? 0
          : Math.round((counts.completed / counts.total) * 100),
    };
  }, [columns]);

  useLayoutEffect(() => {
    columnsRef.current = columns;
  }, [columns]);

  useEffect(() => {
    let isCurrentRequest = true;
    getTasksRequest()
      .then((tasks) => {
        if (!isCurrentRequest) return;
        setColumns(taskListToColumns(tasks));
        setHasLoadedTasks(true);
      })
      .catch((error) => {
        if (!isCurrentRequest) return;
        console.error("Task list request failed.", error);
        setInitialTaskLoadError(
          getUserFacingTaskError(
            error,
            "Unable to load tasks. Please try again."
          )
        );
      })
      .finally(() => {
        if (isCurrentRequest) setIsInitialTaskLoadPending(false);
      });
    return () => {
      isCurrentRequest = false;
    };
  }, [initialTaskLoadAttempt]);

  useEffect(() => {
    if (!taskAnnouncement) return;
    const timeoutId = window.setTimeout(
      () => setTaskAnnouncement(""),
      5000
    );
    return () => window.clearTimeout(timeoutId);
  }, [taskAnnouncement]);

  function commitTaskColumns(nextColumns) {
    if (nextColumns === columnsRef.current) return;
    columnsRef.current = nextColumns;
    setColumns(nextColumns);
  }

  function cancelPendingTaskMoves() {
    taskMoveQueuesRef.current.clear();
    setPendingTaskMoveCount(0);
  }

  useEffect(
    () =>
      subscribeToTaskChanges((savedColumns) => {
        let synchronizedColumns;
        try {
          const latestSavedValue = window.localStorage.getItem(
            TASK_STORAGE_KEY
          );
          if (
            latestSavedValue === null ||
            JSON.stringify(JSON.parse(latestSavedValue)) !==
              JSON.stringify(savedColumns)
          ) {
            return;
          }
          synchronizedColumns = normalizeTaskColumns(savedColumns);
        } catch (error) {
          console.error("Unable to synchronize saved task columns.", error);
          saveTasks(columnsRef.current);
          return;
        }

        if (
          JSON.stringify(synchronizedColumns) ===
          JSON.stringify(columnsRef.current)
        ) {
          return;
        }
        cancelPendingTaskMoves();
        setDraggedTaskId(null);
        setDropTargetColumnId(null);
        setDropIndicator(null);
        setKeyboardMove(null);
        commitTaskColumns(synchronizedColumns);
      }),
    []
  );

  useEffect(() => {
    if (!hasLoadedTasks) return;
    if (!saveTasks(columns)) {
      const timeoutId = window.setTimeout(() => {
        setTaskApiError(
          "Changes could not be saved locally. Please try again."
        );
        retryTaskRequestRef.current = () => {
          if (!saveTasks(columnsRef.current)) return;
          retryTaskRequestRef.current = null;
          setTaskApiError("");
          setTaskFeedback("Changes saved locally.");
        };
      }, 0);
      return () => window.clearTimeout(timeoutId);
    }
  }, [columns, hasLoadedTasks]);

  useEffect(() => {
    if (pendingKeyboardFocusTaskId.current === null) return;
    const taskId = String(pendingKeyboardFocusTaskId.current);
    pendingKeyboardFocusTaskId.current = null;
    taskCardRefs.current.get(taskId)?.focus();
  }, [columns]);

  function retryInitialTaskLoad() {
    setInitialTaskLoadError("");
    setIsInitialTaskLoadPending(true);
    setInitialTaskLoadAttempt((attempt) => attempt + 1);
  }

  function recordTaskStatusChange(previousColumns, nextColumns, taskId) {
    const previousColumn = previousColumns.find((column) =>
      column.tasks.some((task) => String(task.id) === String(taskId))
    );
    const nextColumn = nextColumns.find((column) =>
      column.tasks.some((task) => String(task.id) === String(taskId))
    );
    if (!previousColumn || !nextColumn || previousColumn.id === nextColumn.id) {
      return;
    }
    const task = previousColumn.tasks.find(
      (item) => String(item.id) === String(taskId)
    );
    addNotification(
      `${task.title} moved from ${previousColumn.title} to ${nextColumn.title}.`
    );
  }

  function announceTaskMovement(previousColumns, nextColumns, taskId) {
    const message = getTaskMovementAnnouncement(
      previousColumns,
      nextColumns,
      taskId
    );
    if (
      !message ||
      (message === lastTaskAnnouncementRef.current?.message &&
        String(taskId) === lastTaskAnnouncementRef.current?.taskId)
    ) {
      return;
    }
    lastTaskAnnouncementRef.current = { taskId: String(taskId), message };
    setTaskAnnouncement(message);
  }

  function openCreateModal() {
    if (
      !hasLoadedTasks ||
      taskRequestPendingRef.current ||
      taskMoveQueuesRef.current.size > 0
    ) return;
    setTaskApiError("");
    setTaskFeedback("");
    retryTaskRequestRef.current = null;
    returnFocusRef.current = triggerRef.current;
    setSelectedTask(null);
    const todoTaskCount =
      columns.find((column) => column.id === "todo")?.tasks.length || 0;
    setDefaultTaskDueDate(getStatusBasedDueDate("todo", todoTaskCount));
    setIsModalOpen(true);
  }

  function openEditModal(task, triggerElement) {
    if (
      !hasLoadedTasks ||
      taskRequestPendingRef.current ||
      taskMoveQueuesRef.current.size > 0
    ) return;
    setTaskApiError("");
    setTaskFeedback("");
    retryTaskRequestRef.current = null;
    returnFocusRef.current = triggerElement;
    setSelectedTask(task);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setSelectedTask(null);
  }

  async function runTaskRequest(
    request,
    onSuccess,
    loadingMessage,
    successMessage,
    fallbackErrorMessage = "The task request failed. Please try again."
  ) {
    if (
      taskRequestPendingRef.current ||
      taskMoveQueuesRef.current.size > 0
    ) return false;

    taskRequestPendingRef.current = true;
    setIsTaskRequestPending(true);
    setTaskRequestMessage(loadingMessage);
    setTaskApiError("");
    setTaskFeedback("");

    let response;
    try {
      response = await request();
    } catch (error) {
      console.error("Task API request failed.", error);
      setTaskApiError(getUserFacingTaskError(error, fallbackErrorMessage));
      retryTaskRequestRef.current = () => {
        void runTaskRequest(
          request,
          onSuccess,
          loadingMessage,
          successMessage,
          fallbackErrorMessage
        );
      };
      return false;
    } finally {
      taskRequestPendingRef.current = false;
      setIsTaskRequestPending(false);
      setTaskRequestMessage("");
    }

    retryTaskRequestRef.current = null;
    setTaskApiError("");
    onSuccess(response);
    setTaskFeedback(successMessage);
    return true;
  }

  function saveTask(taskData) {
    if (taskMoveQueuesRef.current.size > 0) return;
    const editingTask = selectedTask;
    const status = taskData.status || "todo";
    const statusTaskCount =
      columnsRef.current.find((column) => column.id === status)?.tasks.length ||
      0;
    const taskPayload = {
      ...taskData,
      description: taskData.description.trim(),
      dueDate:
        taskData.dueDate || getStatusBasedDueDate(status, statusTaskCount),
      label: taskData.label.trim(),
      status,
    };
    const request = editingTask
      ? () => updateTaskRequest(editingTask.id, taskPayload)
      : () => createTaskRequest(taskPayload);
    const onSuccess = (savedTask) => {
      if (editingTask) {
        const currentColumns = columnsRef.current;
        const updatedTask = {
          ...editingTask,
          ...savedTask,
          id: editingTask.id,
        };
        const sourceColumn = currentColumns.find((column) =>
          column.tasks.some(
            (task) => String(task.id) === String(editingTask.id)
          )
        );
        const destinationColumn = currentColumns.find(
          (column) => column.id === updatedTask.status
        );
        const updatedColumns = currentColumns.map((column) => ({
          ...column,
          tasks: column.tasks.map((task) =>
            String(task.id) === String(editingTask.id) ? updatedTask : task
          ),
        }));
        const nextColumns =
          sourceColumn &&
          destinationColumn &&
          sourceColumn.id !== destinationColumn.id
            ? moveTaskToPosition(
                updatedColumns,
                editingTask.id,
                destinationColumn.id,
                destinationColumn.tasks.length
              )
            : updatedColumns;
        recordTaskStatusChange(currentColumns, nextColumns, editingTask.id);
        addNotification(`Task updated: ${updatedTask.title}.`);
        setColumns(nextColumns);
      } else {
        const createdTask = { ...taskPayload, ...savedTask };
        const targetColumn = createdTask.status || "todo";
        setColumns((previousColumns) =>
          previousColumns.map((column) =>
            column.id === targetColumn &&
            !column.tasks.some(
              (task) => String(task.id) === String(createdTask.id)
            )
              ? { ...column, tasks: [...column.tasks, createdTask] }
              : column
          )
        );
        addNotification(`Task created: ${createdTask.title}.`);
      }
      closeModal();
    };
    void runTaskRequest(
      request,
      onSuccess,
      editingTask ? "Saving task..." : "Creating task...",
      editingTask ? "Task updated." : "Task created.",
      editingTask
        ? "Unable to save changes. Please try again."
        : "Unable to create the task. Please try again."
    );
  }

  function deleteTask(taskId, triggerElement) {
    if (
      !hasLoadedTasks ||
      pendingDeleteTask ||
      taskRequestPendingRef.current ||
      taskMoveQueuesRef.current.size > 0
    ) return;

    const deletedTask = columnsRef.current
      .flatMap((column) => column.tasks)
      .find((task) => String(task.id) === String(taskId));
    if (!deletedTask) return;

    deleteTriggerRef.current = triggerElement;
    setTaskApiError("");
    setTaskFeedback("");
    retryTaskRequestRef.current = null;
    setPendingDeleteTask(deletedTask);
  }

  function cancelDeleteTask() {
    if (taskRequestPendingRef.current) return;
    setPendingDeleteTask(null);
    setTaskApiError("");
    retryTaskRequestRef.current = null;
  }

  function confirmDeleteTask() {
    if (!pendingDeleteTask || taskRequestPendingRef.current) return;
    const deletedTask = pendingDeleteTask;

    void runTaskRequest(
      () => deleteTaskRequest(deletedTask.id),
      () => {
        setColumns((previousColumns) =>
          previousColumns.map((column) => ({
            ...column,
            tasks: column.tasks.filter(
              (task) => String(task.id) !== String(deletedTask.id)
            ),
          }))
        );
        addNotification(`Task deleted: ${deletedTask.title}.`);
        setPendingDeleteTask(null);
      },
      "Deleting task...",
      "Task deleted.",
      "Unable to delete the task. Please try again."
    );
  }

  function moveTask(
    taskId,
    destinationColumnId,
    insertionIndex,
    focusAfterMove = false
  ) {
    if (taskRequestPendingRef.current) return;
    const currentColumns = columnsRef.current;
    const previousPosition = getTaskPosition(currentColumns, taskId);
    if (!previousPosition) return;
    const destinationColumn = currentColumns.find(
      (column) => column.id === destinationColumnId
    );
    if (!destinationColumn) return;

    const nextColumns = moveTaskToPosition(
      currentColumns,
      taskId,
      destinationColumnId,
      insertionIndex
    );
    if (nextColumns === currentColumns) return;
    const nextPosition = getTaskPosition(nextColumns, taskId);
    if (!nextPosition) return;
    if (focusAfterMove) pendingKeyboardFocusTaskId.current = taskId;

    commitTaskColumns(nextColumns);
    announceTaskMovement(currentColumns, nextColumns, taskId);
    setTaskMoveError("");
    if (previousPosition.columnId === nextPosition.columnId) return;

    const taskKey = String(taskId);
    let moveState = taskMoveQueuesRef.current.get(taskKey);
    if (!moveState) {
      moveState = {
        sequence: 0,
        queue: Promise.resolve(),
        confirmedPosition: previousPosition,
      };
      taskMoveQueuesRef.current.set(taskKey, moveState);
      setPendingTaskMoveCount(taskMoveQueuesRef.current.size);
    }
    moveState.sequence += 1;
    const sequence = moveState.sequence;
    const destinationId = nextPosition.columnId;
    const requestMove = () =>
      taskMoveQueuesRef.current.get(taskKey) === moveState
        ? updateTaskRequest(taskId, { status: destinationId })
        : undefined;
    moveState.queue = moveState.queue.then(requestMove, requestMove).then(
      () => {
        if (taskMoveQueuesRef.current.get(taskKey) !== moveState) return;
        const confirmedPosition = nextPosition;
        const previousConfirmedPosition = moveState.confirmedPosition;
        moveState.confirmedPosition = confirmedPosition;
        if (moveState.sequence !== sequence) return;

        if (previousConfirmedPosition.columnId !== confirmedPosition.columnId) {
          const task = columnsRef.current
            .flatMap((column) => column.tasks)
            .find((item) => String(item.id) === taskKey);
          const sourceColumn = columnsRef.current.find(
            (column) => column.id === previousConfirmedPosition.columnId
          );
          const targetColumn = columnsRef.current.find(
            (column) => column.id === confirmedPosition.columnId
          );
          if (task && sourceColumn && targetColumn) {
            addNotification(
              `${task.title} moved from ${sourceColumn.title} to ${targetColumn.title}.`
            );
          }
        }
        taskMoveQueuesRef.current.delete(taskKey);
        setPendingTaskMoveCount(taskMoveQueuesRef.current.size);
      },
      (error) => {
        if (
          taskMoveQueuesRef.current.get(taskKey) !== moveState ||
          moveState.sequence !== sequence
        ) return;
        const latestColumns = columnsRef.current;
        const rollbackColumns = moveTaskToPosition(
          latestColumns,
          taskId,
          moveState.confirmedPosition.columnId,
          moveState.confirmedPosition.index
        );
        if (rollbackColumns !== latestColumns) {
          commitTaskColumns(rollbackColumns);
          announceTaskMovement(latestColumns, rollbackColumns, taskId);
        }
        const taskTitle =
          latestColumns
            .flatMap((column) => column.tasks)
            .find((item) => String(item.id) === taskKey)?.title || "Task";
        console.error("Task move API request failed.", error);
        const message = getUserFacingTaskError(
          error,
          "Please try moving it again."
        );
        setTaskMoveError(`Unable to move ${taskTitle}. ${message}`);
        taskMoveQueuesRef.current.delete(taskKey);
        setPendingTaskMoveCount(taskMoveQueuesRef.current.size);
      }
    );
  }

  function handleTaskDragStart(taskId, event) {
    if (!hasLoadedTasks || taskRequestPendingRef.current) return;
    event.dataTransfer.setData("text/plain", String(taskId));
    event.dataTransfer.effectAllowed = "move";
    setDraggedTaskId(taskId);
    setKeyboardMove(null);
  }

  function handleColumnDragOver(columnId, event) {
    if (!hasLoadedTasks) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTargetColumnId(columnId);
  }

  function handleColumnDragLeave(columnId, event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setDropTargetColumnId((currentColumnId) =>
        currentColumnId === columnId ? null : currentColumnId
      );
      setDropIndicator((currentIndicator) =>
        currentIndicator?.columnId === columnId ? null : currentIndicator
      );
    }
  }

  function handleTaskDragOver(columnId, targetTaskId, event) {
    if (!hasLoadedTasks) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTargetColumnId(columnId);
    if (String(draggedTaskId) === String(targetTaskId)) {
      setDropIndicator(null);
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    setDropIndicator({
      columnId,
      taskId: targetTaskId,
      position:
        event.clientY < bounds.top + bounds.height / 2 ? "before" : "after",
    });
  }

  function handleTaskDrop(columnId, event, targetTaskId = null) {
    if (!hasLoadedTasks) return;
    event.preventDefault();
    event.stopPropagation();
    const taskId = event.dataTransfer.getData("text/plain");
    const currentColumns = columnsRef.current;
    let targetPosition = null;
    if (targetTaskId !== null) {
      const bounds = event.currentTarget.getBoundingClientRect();
      targetPosition =
        event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    }
    if (taskId) {
      const sourceColumnIndex = currentColumns.findIndex((column) =>
        column.tasks.some((task) => String(task.id) === taskId)
      );
      const destinationColumnIndex = currentColumns.findIndex(
        (column) => column.id === columnId
      );
      if (sourceColumnIndex !== -1 && destinationColumnIndex !== -1) {
        const destinationTasks = currentColumns[
          destinationColumnIndex
        ].tasks.filter((task) => String(task.id) !== taskId);
        const targetIndex =
          targetTaskId === null
            ? destinationTasks.length
            : destinationTasks.findIndex(
                (item) => String(item.id) === String(targetTaskId)
              );
        if (targetIndex !== -1) {
          moveTask(
            taskId,
            columnId,
            targetIndex + (targetPosition === "after" ? 1 : 0)
          );
        }
      }
    }
    setDraggedTaskId(null);
    setDropTargetColumnId(null);
    setDropIndicator(null);
  }

  function handleTaskKeyDown(taskId, event) {
    if (
      event.target !== event.currentTarget ||
      !hasLoadedTasks ||
      taskRequestPendingRef.current
    ) return;
    const activeMove =
      keyboardMove && String(keyboardMove.taskId) === String(taskId);

    if (event.key === "Tab" && activeMove) {
      setKeyboardMove(null);
      return;
    }
    if (
      (event.key === "Enter" || event.key === " ") &&
      (!keyboardMove || activeMove)
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (!keyboardMove) {
        const sourceColumnIndex = columns.findIndex((column) =>
          column.tasks.some((task) => String(task.id) === String(taskId))
        );
        if (sourceColumnIndex === -1) return;
        const sourceColumn = columns[sourceColumnIndex];
        const sourceIndex = sourceColumn.tasks.findIndex(
          (task) => String(task.id) === String(taskId)
        );
        setKeyboardMove({
          taskId,
          sourceColumnId: sourceColumn.id,
          columnId: sourceColumn.id,
          index: sourceIndex,
        });
        return;
      }
      moveTask(
        keyboardMove.taskId,
        keyboardMove.columnId,
        keyboardMove.index,
        true
      );
      setKeyboardMove(null);
      return;
    }
    if (event.key === "Escape" && activeMove) {
      event.preventDefault();
      event.stopPropagation();
      setKeyboardMove(null);
      return;
    }
    if (!activeMove) return;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const currentColumnIndex = columns.findIndex(
      (column) => column.id === keyboardMove.columnId
    );
    let destinationColumnIndex = currentColumnIndex;
    let destinationIndex = keyboardMove.index;
    if (event.key === "ArrowLeft") destinationColumnIndex -= 1;
    if (event.key === "ArrowRight") destinationColumnIndex += 1;
    if (
      destinationColumnIndex < 0 ||
      destinationColumnIndex >= columns.length
    ) return;

    const destinationColumn = columns[destinationColumnIndex];
    const availableSlots =
      destinationColumn.tasks.length -
      (destinationColumn.id === keyboardMove.sourceColumnId ? 1 : 0);
    if (event.key === "ArrowUp") destinationIndex -= 1;
    if (event.key === "ArrowDown") destinationIndex += 1;
    destinationIndex = Math.max(
      0,
      Math.min(destinationIndex, availableSlots)
    );
    if (
      destinationColumn.id === keyboardMove.columnId &&
      destinationIndex === keyboardMove.index
    ) return;
    setKeyboardMove({
      ...keyboardMove,
      columnId: destinationColumn.id,
      index: destinationIndex,
    });
  }

  function handleTaskDragEnd() {
    setDraggedTaskId(null);
    setDropTargetColumnId(null);
    setDropIndicator(null);
  }

  function retryTaskRequest() {
    retryTaskRequestRef.current?.();
  }

  function setTaskCardRef(taskId, element) {
    const key = String(taskId);
    if (element) {
      taskCardRefs.current.set(key, element);
    } else {
      taskCardRefs.current.delete(key);
    }
  }

  return {
    columns,
    taskColumns,
    taskStats,
    hasLoadedTasks,
    isInitialTaskLoadPending,
    initialTaskLoadError,
    retryInitialTaskLoad,
    taskApiError,
    taskMoveError,
    pendingTaskMoveCount,
    taskFeedback,
    isTaskRequestPending,
    taskRequestMessage,
    retryTaskRequestRef,
    retryTaskRequest,
    setTaskCardRef,
    triggerRef,
    returnFocusRef,
    taskCardRefs,
    isModalOpen,
    selectedTask,
    defaultTaskDueDate,
    pendingDeleteTask,
    deleteTriggerRef,
    openCreateModal,
    openEditModal,
    closeModal,
    saveTask,
    deleteTask,
    cancelDeleteTask,
    confirmDeleteTask,
    clearTaskApiError: () => {
      setTaskApiError("");
      retryTaskRequestRef.current = null;
    },
    draggedTaskId,
    dropTargetColumnId,
    dropIndicator,
    keyboardMove,
    taskAnnouncement,
    handleTaskDragStart,
    handleTaskDragEnd,
    handleColumnDragOver,
    handleColumnDragLeave,
    handleTaskDragOver,
    handleTaskDrop,
    handleTaskKeyDown,
  };
}
