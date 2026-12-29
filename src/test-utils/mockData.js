export const TEST_TASK_STORAGE_KEY = "taskflow-team-board.columns";

export const fallbackTasks = [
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

export function getTaskApiTestResponse() {
  const saved = localStorage.getItem(TEST_TASK_STORAGE_KEY);
  if (saved !== null) {
    try {
      const columns = JSON.parse(saved);
      if (Array.isArray(columns)) {
        return columns.flatMap((column) =>
          column.tasks.map((task) => ({ ...task, status: column.id }))
        );
      }
    } catch {
      return structuredClone(fallbackTasks);
    }
  }
  return structuredClone(fallbackTasks);
}
