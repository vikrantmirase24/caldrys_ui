import { Icon } from "./Icon.jsx";

export function TableRowActions({
  label = "record",
  onView,
  onEdit,
  onDelete,
  extraButton,
}) {
  return (
    <div className="unit-row-actions">
      {onView && (
        <button
          className="unit-row-action-view"
          type="button"
          aria-label={`View ${label}`}
          title="View"
          onClick={onView}
        >
          <Icon name="eye" size={16} />
        </button>
      )}
      {onEdit && (
        <button
          className="unit-row-action-edit"
          type="button"
          aria-label={`Edit ${label}`}
          title="Edit"
          onClick={onEdit}
        >
          <Icon name="edit" size={16} />
        </button>
      )}
      {onDelete && (
        <button
          className="unit-row-action-delete"
          type="button"
          aria-label={`Delete ${label}`}
          title="Delete"
          onClick={onDelete}
        >
          <Icon name="trash" size={16} />
        </button>
      )}
      {extraButton}
    </div>
  );
}