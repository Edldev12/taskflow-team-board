import { useEffect, useLayoutEffect, useRef } from "react";
import "./TaskModal.css";

function DeleteConfirmationDialog({
  task,
  isOpen,
  isDeleting,
  returnFocusRef,
  fallbackFocusRef,
  errorMessage = "",
  onCancel,
  onConfirm,
  onRetry,
}) {
  const dialogRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  const isDeletingRef = useRef(isDeleting);

  useLayoutEffect(() => {
    onCancelRef.current = onCancel;
    isDeletingRef.current = isDeleting;
  }, [isDeleting, onCancel]);

  useEffect(() => {
    if (!isOpen) return;

    const dialog = dialogRef.current;
    if (!dialog) return;
    const elementToRestore = returnFocusRef?.current;
    const fallbackElement = fallbackFocusRef?.current;
    dialog.querySelector("button:not(:disabled)")?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !isDeletingRef.current) {
        event.preventDefault();
        onCancelRef.current();
      }

      if (event.key === "Tab") {
        const focusableElements = dialog.querySelectorAll(
          "button:not(:disabled)"
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (!firstElement) {
          event.preventDefault();
          dialog.focus();
        } else if (
          event.shiftKey &&
          (document.activeElement === firstElement ||
            document.activeElement === dialog ||
            !dialog.contains(document.activeElement))
        ) {
          event.preventDefault();
          lastElement.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === lastElement ||
            document.activeElement === dialog ||
            !dialog.contains(document.activeElement))
        ) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (elementToRestore?.isConnected) {
        elementToRestore.focus();
      } else {
        fallbackElement?.focus();
      }
    };
  }, [fallbackFocusRef, isOpen, returnFocusRef]);

  useEffect(() => {
    if (isOpen && isDeleting) dialogRef.current?.focus();
  }, [isDeleting, isOpen]);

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
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby="delete-confirmation-title"
        aria-describedby={
          errorMessage
            ? "delete-confirmation-description delete-confirmation-error"
            : "delete-confirmation-description"
        }
        aria-busy={isDeleting || undefined}
      >
        <div className="modal-header">
          <h2 id="delete-confirmation-title">Delete task?</h2>
        </div>
        <p id="delete-confirmation-description" className="delete-confirmation-copy">
          Are you sure you want to delete <strong>{task.title}</strong>? This
          action cannot be undone.
        </p>
        {errorMessage && (
          <p
            id="delete-confirmation-error"
            className="form-error"
            role="alert"
          >
            {errorMessage}
          </p>
        )}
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
            onClick={errorMessage ? onRetry : onConfirm}
            disabled={isDeleting}
          >
            {isDeleting
              ? "Deleting..."
              : errorMessage
                ? "Retry Delete"
                : "Confirm Delete"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default DeleteConfirmationDialog;
