import { vi } from "vitest";

const taskStorageKey = "taskflow-team-board.columns";
const fallbackTasks = [
  { id: 1, title: "Design landing page", label: "Design", priority: "High", status: "todo" },
  { id: 2, title: "Review project requirements", label: "Planning", priority: "Medium", status: "todo" },
  { id: 3, title: "Create navigation layout", label: "Frontend", priority: "Low", status: "todo" },
  { id: 8, title: "Prepare project documentation", label: "Planning", priority: "Medium", status: "todo" },
  { id: 4, title: "Build dashboard interface", label: "Frontend", priority: "High", status: "in-progress" },
  { id: 5, title: "Implement responsive layout", label: "Design", priority: "Medium", status: "in-progress" },
  { id: 9, title: "Develop task components", label: "Frontend", priority: "High", status: "in-progress" },
  { id: 6, title: "Set up React project", label: "Development", priority: "High", status: "done" },
  { id: 7, title: "Create project structure", label: "Planning", priority: "Low", status: "done" },
  { id: 10, title: "Configure Vite", label: "Development", priority: "Medium", status: "done" },
];

export const createTaskApi = vi.fn();
export const deleteTaskApi = vi.fn();
export const getTasksApi = vi.fn();
export const updateTaskApi = vi.fn();

export const createTask = createTaskApi;
export const deleteTask = deleteTaskApi;
export const getTasks = getTasksApi;
export const updateTask = updateTaskApi;

function getTaskApiTestResponse() {
  const saved = localStorage.getItem(taskStorageKey);
  if (saved === null) return fallbackTasks;

  try {
    const columns = JSON.parse(saved);
    if (!Array.isArray(columns)) return fallbackTasks;
    return columns.flatMap((column) =>
      column.tasks.map((task) => ({ ...task, status: column.id }))
    );
  } catch {
    return fallbackTasks;
  }
}

export function resetTaskApiMocks() {
  let createdTaskId = 0;
  createTaskApi
    .mockReset()
    .mockImplementation(async (task) => ({
      ...task,
      id: `created-${++createdTaskId}`,
    }));
  deleteTaskApi
    .mockReset()
    .mockImplementation(async (taskId) => ({ success: true, id: taskId }));
  getTasksApi
    .mockReset()
    .mockImplementation(async () => getTaskApiTestResponse());
  updateTaskApi
    .mockReset()
    .mockImplementation(async (taskId, updates) => ({
      ...updates,
      id: taskId,
    }));
}
