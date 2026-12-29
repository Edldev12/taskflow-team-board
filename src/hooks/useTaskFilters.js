import { useEffect, useRef, useState } from "react";

export const TASK_FILTER_DEFAULTS = {
  search: "",
  status: "all",
  priority: "all",
  label: "all",
};

export function readTaskFiltersFromUrl(columns) {
  const params = new URLSearchParams(window.location.search);
  const status = params.get("status") || "all";
  const priority = params.get("priority") || "all";
  const label = params.get("label") || "all";
  const validStatuses = columns.map((column) => column.id);
  const validLabels = new Set(
    columns.flatMap((column) =>
      column.tasks.map((task) => task.label).filter(Boolean)
    )
  );

  return {
    ...TASK_FILTER_DEFAULTS,
    search: params.get("search") || "",
    status:
      status === "all" || validStatuses.includes(status) ? status : "all",
    priority:
      priority === "all" || ["Low", "Medium", "High"].includes(priority)
        ? priority
        : "all",
    label: label === "all" || validLabels.has(label) ? label : "all",
  };
}

export default function useTaskFilters(initialColumns, columnsLoaded = false) {
  const [taskFilters, setTaskFilters] = useState(() =>
    readTaskFiltersFromUrl(initialColumns)
  );
  const previousColumnsLoadedRef = useRef(false);

  useEffect(() => {
    if (columnsLoaded && !previousColumnsLoadedRef.current) {
      setTaskFilters(readTaskFiltersFromUrl(initialColumns));
    }
    previousColumnsLoadedRef.current = columnsLoaded;
  }, [columnsLoaded, initialColumns]);

  useEffect(() => {
    function handlePopState() {
      setTaskFilters(readTaskFiltersFromUrl(initialColumns));
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [initialColumns]);

  function updateTaskFilter(name, value) {
    const nextFilters = { ...taskFilters, [name]: value };
    const params = new URLSearchParams(window.location.search);
    Object.entries(TASK_FILTER_DEFAULTS).forEach(
      ([key, defaultValue]) => {
        if (nextFilters[key] === defaultValue) {
          params.delete(key);
        } else {
          params.set(key, nextFilters[key]);
        }
      }
    );

    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    if (name === "search") {
      window.history.replaceState(window.history.state, "", nextUrl);
    } else {
      window.history.pushState(window.history.state, "", nextUrl);
    }
    setTaskFilters(nextFilters);
  }

  function clearTaskFilters() {
    const nextFilters = { ...TASK_FILTER_DEFAULTS };
    const params = new URLSearchParams(window.location.search);
    Object.keys(TASK_FILTER_DEFAULTS).forEach((key) => params.delete(key));
    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    window.history.pushState(window.history.state, "", nextUrl);
    setTaskFilters(nextFilters);
  }

  function syncTaskFiltersFromColumns(columns) {
    setTaskFilters(readTaskFiltersFromUrl(columns));
  }

  return {
    taskFilters,
    taskSearchQuery: taskFilters.search,
    setTaskSearchQuery: (value) => updateTaskFilter("search", value),
    updateTaskFilter,
    clearTaskFilters,
    syncTaskFiltersFromColumns,
  };
}
