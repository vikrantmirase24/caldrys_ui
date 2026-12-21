import { Icon } from "./Icon.jsx";
import { StatusMessage } from "./StatusMessage.jsx";

export function ConfirmDeleteModal({
  isOpen,
  title = "Delete record?",
  itemName,
  description,
  error,
  isDeleting = false,
  confirmLabel = "Delete",
  onCancel,
  onConfirm,
}) {
  if (!isOpen) return null;

  return (
    <div
      className="force-logout-overlay"
      style={{ zIndex: 1300 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isDeleting) onCancel();
      }}
    >
      <section
        className="force-logout-modal unit-delete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="common-delete-title"
      >
        <span className="unit-delete-icon" aria-hidden="true">
          <Icon name="trash" size={20} />
        </span>
        <h2 id="common-delete-title">{title}</h2>
        <p>
          {description || (
            <>
              This action cannot be undone. Are you sure you want to delete{" "}
              <strong>{itemName}</strong>?
            </>
          )}
        </p>

        {error && <StatusMessage type="error" message={error} />}

        <div className="force-logout-actions">
          <button
            className="force-logout-cancel"
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            className="unit-delete-confirm"
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? "Deleting..." : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}