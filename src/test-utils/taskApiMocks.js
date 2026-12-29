import { vi } from "vitest";
import { getTaskApiTestResponse } from "./mockData";

let createdTaskId = 0;

export const createTask = vi.fn();
export const deleteTask = vi.fn();
export const getTasks = vi.fn();
export const updateTask = vi.fn();
export {
  createTask as createTaskApi,
  deleteTask as deleteTaskApi,
  getTasks as getTasksApi,
  updateTask as updateTaskApi,
};

export function resetTaskApiMocks() {
  createdTaskId = 0;
  createTask.mockReset().mockImplementation(async (task) => ({
    ...task,
    id: `created-${++createdTaskId}`,
  }));
  updateTask.mockReset().mockImplementation(async (taskId, updates) => ({
    ...updates,
    id: taskId,
  }));
  deleteTask.mockReset().mockImplementation(async (taskId) => ({
    success: true,
    id: taskId,
  }));
  getTasks.mockReset().mockImplementation(async () => getTaskApiTestResponse());
}
