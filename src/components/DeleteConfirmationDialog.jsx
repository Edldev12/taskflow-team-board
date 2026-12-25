import { useEffect, useRef } from "react";
import "./TaskModal.css";

function DeleteConfirmationDialog({
  task,
  isOpen,
  isDeleting,
  returnFocusRef,
  onCancel,
  onConfirm,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const dialog = dialogRef.current;
    const elementToRestore = returnFocusRef?.current;
    const focusableElements = dialog.querySelectorAll(
      'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    firstElement?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !isDeleting) {
        event.preventDefault();
        onCancel();
      }

      if (event.key === "Tab") {
        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault();
          lastElement?.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault();
          firstElement?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      elementToRestore?.focus();
    };
  }, [isOpen, isDeleting, onCancel, returnFocusRef]);

  if (!isOpen || !task) return null;

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (!isDeleting && event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        ref={dialogRef}
        className="task-modal delete-confirmation-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-confirmation-title"
        aria-describedby="delete-confirmation-description"
      >
        <div className="modal-header">
          <h2 id="delete-confirmation-title">Delete task?</h2>
        </div>
        <p id="delete-confirmation-description" className="delete-confirmation-copy">
          Are you sure you want to delete <strong>{task.title}</strong>? This
          action cannot be undone.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="cancel-button"
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="delete-confirm-button"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default DeleteConfirmationDialog;
