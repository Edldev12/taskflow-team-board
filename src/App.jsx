import { useEffect, useRef, useState } from "react";
import "./App.css";
import CalendarPage from "./components/CalendarPage";
import Header from "./components/Header";
import HelpCenter from "./components/HelpCenter";
import MyTasksPage from "./components/MyTasksPage";
import SettingsPage from "./components/SettingsPage";
import TaskColumn from "./components/TaskColumn";
import TaskModal from "./components/TaskModal";
import DeleteConfirmationDialog from "./components/DeleteConfirmationDialog";
import YourProgressPage from "./components/YourProgressPage";
import useNotifications from "./hooks/useNotifications";
import useTaskFilters from "./hooks/useTaskFilters";
import useTasks from "./hooks/useTasks";
import useTheme from "./hooks/useTheme";
import {
  loadApplicationPreferences,
  saveApplicationPreferences,
} from "./utils/applicationPreferencesStorage";
import { loadProfile, saveProfile } from "./utils/profileStorage";

function App() {
  const { theme, themePreference, setThemePreference } = useTheme();
  const { notifications, addNotification, markNotificationsRead } =
    useNotifications();
  const {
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
    retryTaskRequest,
    triggerRef,
    returnFocusRef,
    setTaskCardRef,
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
    clearTaskApiError,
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
  } = useTasks(addNotification);
  const taskFiltersState = useTaskFilters(
    columns,
    hasLoadedTasks
  );
  const [profile, setProfile] = useState(loadProfile);
  const [applicationPreferences, setApplicationPreferences] = useState(
    loadApplicationPreferences
  );
  const [activePage, setActivePage] = useState("dashboard");
  const mainContentRef = useRef(null);

  useEffect(() => {
    const rootElement = document.documentElement;
    if (applicationPreferences.motionPreference === "reduced") {
      rootElement.setAttribute("data-app-motion", "reduced");
    } else {
      rootElement.removeAttribute("data-app-motion");
    }
    return () => rootElement.removeAttribute("data-app-motion");
  }, [applicationPreferences.motionPreference]);

  function toggleTheme(selectedTheme) {
    setThemePreference(selectedTheme);
  }

  function handleSaveProfile(nextProfile) {
    if (!saveProfile(nextProfile)) return false;
    setProfile(nextProfile);
    return true;
  }

  function handleApplicationPreferencesChange(nextPreferences) {
    if (!saveApplicationPreferences(nextPreferences)) return false;
    setApplicationPreferences(nextPreferences);
    return true;
  }

  return (
    <div
      className="app-layout"
      data-theme={theme}
      data-motion-preference={applicationPreferences.motionPreference}
      data-task-density={
        applicationPreferences.compactTaskCards ? "compact" : "comfortable"
      }
    >
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">✓</div>
          <div>
            <h2>TaskFlow</h2>
            <p>Plan Smart. Work Better.</p>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <span className="nav-section-label">WORKSPACE</span>
          <a
            href="#dashboard"
            className={`nav-link${activePage === "dashboard" ? " active" : ""}`}
            aria-current={activePage === "dashboard" ? "page" : undefined}
            aria-label="Dashboard"
            onClick={() => setActivePage("dashboard")}
          >
            <span className="nav-icon" aria-hidden="true">▦</span>
            <span className="nav-label">Dashboard</span>
          </a>
          <a
            href="#my-tasks"
            className={`nav-link${activePage === "my-tasks" ? " active" : ""}`}
            aria-current={activePage === "my-tasks" ? "page" : undefined}
            aria-label="My Tasks"
            onClick={() => setActivePage("my-tasks")}
          >
            <span className="nav-icon" aria-hidden="true">☑</span>
            <span className="nav-label">My Tasks</span>
          </a>
          <a
            href="#calendar"
            className={`nav-link${activePage === "calendar" ? " active" : ""}`}
            aria-current={activePage === "calendar" ? "page" : undefined}
            aria-label="Calendar"
            onClick={() => setActivePage("calendar")}
          >
            <span className="nav-icon" aria-hidden="true">▣</span>
            <span className="nav-label">Calendar</span>
          </a>
          <a
            href="#settings"
            className={`nav-link${activePage === "settings" ? " active" : ""}`}
            aria-current={activePage === "settings" ? "page" : undefined}
            aria-label="Settings"
            onClick={() => setActivePage("settings")}
          >
            <span className="nav-icon" aria-hidden="true">⚙</span>
            <span className="nav-label">Settings</span>
          </a>
          <a
            href="#help"
            className={`nav-link${activePage === "help" ? " active" : ""}`}
            aria-current={activePage === "help" ? "page" : undefined}
            aria-label="Help"
            onClick={() => setActivePage("help")}
          >
            <span className="nav-icon" aria-hidden="true">?</span>
            <span className="nav-label">Help</span>
          </a>
          <div className="sidebar-divider"></div>
          <a
            href="#your-progress"
            className={`nav-link${activePage === "progress" ? " active" : ""}`}
            aria-current={activePage === "progress" ? "page" : undefined}
            aria-label="Your Progress"
            onClick={() => setActivePage("progress")}
          >
            <span className="nav-icon" aria-hidden="true">◷</span>
            <span className="nav-label">Your Progress</span>
          </a>
        </nav>
      </aside>

      <main ref={mainContentRef} className="main-layout" tabIndex={-1}>
        <Header
          profile={profile}
          theme={theme}
          onThemeChange={toggleTheme}
          searchQuery={taskFiltersState.taskSearchQuery}
          onSearchQueryChange={taskFiltersState.setTaskSearchQuery}
          notifications={notifications}
          onNotificationsRead={markNotificationsRead}
        />

        {isTaskRequestPending && (
          <p className="task-request-status" role="status" aria-live="polite">
            {taskRequestMessage}
          </p>
        )}
        {pendingTaskMoveCount > 0 && (
          <p className="task-request-status" role="status" aria-live="polite">
            Saving task movement...
          </p>
        )}
        {(initialTaskLoadError || taskApiError) &&
          !isModalOpen &&
          !pendingDeleteTask && (
            <div className="task-request-error" role="alert">
              <p>{initialTaskLoadError || taskApiError}</p>
              <button
                type="button"
                onClick={() =>
                  initialTaskLoadError
                    ? retryInitialTaskLoad()
                    : retryTaskRequest()
                }
                disabled={
                  isTaskRequestPending ||
                  isInitialTaskLoadPending
                }
              >
                Retry
              </button>
            </div>
          )}
        {taskMoveError && (
          <div className="task-request-error" role="alert">
            <p>{taskMoveError}</p>
          </div>
        )}
        {taskFeedback && (
          <p className="task-request-feedback" role="status" aria-live="polite">
            {taskFeedback}
          </p>
        )}

        {activePage === "help" ? (
          <HelpCenter onReturnToDashboard={() => setActivePage("dashboard")} />
        ) : activePage === "settings" ? (
          <SettingsPage
            theme={theme}
            themePreference={themePreference}
            onThemePreferenceChange={setThemePreference}
            profile={profile}
            onSaveProfile={handleSaveProfile}
            applicationPreferences={applicationPreferences}
            onApplicationPreferencesChange={
              handleApplicationPreferencesChange
            }
          />
        ) : activePage === "progress" ? (
          <YourProgressPage
            totalTasks={taskStats.total}
            completedTasks={taskStats.completed}
            pendingTasks={taskStats.pending}
            completionPercentage={taskStats.completionPercentage}
          />
        ) : activePage === "calendar" ? (
          <CalendarPage
            columns={columns}
            onEditTask={openEditModal}
            isEditModalOpen={isModalOpen}
          />
        ) : activePage === "my-tasks" ? (
          <MyTasksPage
            columns={columns}
            searchQuery={taskFiltersState.taskSearchQuery}
            taskFilters={taskFiltersState.taskFilters}
            onFilterChange={taskFiltersState.updateTaskFilter}
            onClearFilters={taskFiltersState.clearTaskFilters}
            onCreateTask={openCreateModal}
            onEditTask={openEditModal}
            onDeleteTask={deleteTask}
            createButtonRef={triggerRef}
            isTaskActionDisabled={
              !hasLoadedTasks ||
              isTaskRequestPending ||
              pendingTaskMoveCount > 0
            }
          />
        ) : (
          <section className="dashboard-content" id="dashboard">
            <div className="dashboard-heading">
              <div>
                <h1>My Tasks</h1>
                <p>Organize your work and stay on track.</p>
              </div>
              <button
                ref={triggerRef}
                className="add-task-button"
                onClick={openCreateModal}
                disabled={
                  !hasLoadedTasks ||
                  isTaskRequestPending ||
                  pendingTaskMoveCount > 0
                }
                type="button"
              >
                <span>+</span> Add Task
              </button>
            </div>

            <div
              className="task-board"
              aria-busy={isInitialTaskLoadPending}
            >
              {isInitialTaskLoadPending ? (
                <div
                  className="task-board-skeleton"
                  role="status"
                  aria-label="Loading tasks"
                >
                  {taskColumns.map((column) => (
                    <div className="task-column-skeleton" key={column.id}>
                      <span className="skeleton-line skeleton-heading" />
                      <span className="skeleton-line" />
                      <span className="skeleton-line skeleton-short" />
                      <span className="skeleton-line" />
                    </div>
                  ))}
                </div>
              ) : (
                columns.map((column) => (
                  <TaskColumn
                    key={column.id}
                    column={column}
                    searchQuery={taskFiltersState.taskSearchQuery}
                    onEdit={openEditModal}
                    onDelete={deleteTask}
                    isTaskActionDisabled={
                      !hasLoadedTasks ||
                      isTaskRequestPending ||
                      pendingTaskMoveCount > 0
                    }
                    draggedTaskId={draggedTaskId}
                    dropIndicator={dropIndicator}
                    keyboardMove={keyboardMove}
                    isDropTarget={
                      dropTargetColumnId === column.id ||
                      keyboardMove?.columnId === column.id
                    }
                    onTaskDragStart={handleTaskDragStart}
                    onTaskDragEnd={handleTaskDragEnd}
                    onTaskDragOver={(taskId, event) =>
                      handleTaskDragOver(column.id, taskId, event)
                    }
                    onTaskKeyDown={handleTaskKeyDown}
                    onTaskCardRef={setTaskCardRef}
                    onColumnDragOver={(event) =>
                      handleColumnDragOver(column.id, event)
                    }
                    onColumnDragLeave={(event) =>
                      handleColumnDragLeave(column.id, event)
                    }
                    onTaskDrop={(event, targetTaskId) =>
                      handleTaskDrop(column.id, event, targetTaskId)
                    }
                  />
                ))
              )}
            </div>
            <p id="task-keyboard-help" className="visually-hidden">
              Press Enter or Space on a task to pick it up. Use the arrow keys to
              choose a column and position, then press Enter or Space to drop.
              Press Escape to cancel. Tab cancels movement and continues navigation.
            </p>
            <div
              className={`task-movement-notification${taskAnnouncement ? " is-visible" : ""}`}
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <span className="task-movement-notification-icon" aria-hidden="true">
                ✓
              </span>
              {taskAnnouncement}
            </div>
          </section>
        )}

        {isModalOpen && (
          <TaskModal
            isOpen={isModalOpen}
            onClose={closeModal}
            onSave={saveTask}
            onClearApiError={clearTaskApiError}
            onRetry={retryTaskRequest}
            apiError={taskApiError}
            isSaving={isTaskRequestPending}
            task={selectedTask}
            defaultDueDate={defaultTaskDueDate}
            returnFocusRef={returnFocusRef}
          />
        )}
        {pendingDeleteTask && (
          <DeleteConfirmationDialog
            task={pendingDeleteTask}
            isOpen={Boolean(pendingDeleteTask)}
            isDeleting={isTaskRequestPending}
            returnFocusRef={deleteTriggerRef}
            fallbackFocusRef={mainContentRef}
            errorMessage={taskApiError}
            onRetry={retryTaskRequest}
            onCancel={cancelDeleteTask}
            onConfirm={confirmDeleteTask}
          />
        )}
      </main>
    </div>
  );
}

export default App;
