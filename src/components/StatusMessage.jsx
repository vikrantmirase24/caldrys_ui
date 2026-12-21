import { Icon } from "./Icon.jsx";

export function StatusMessage({ type, message, title, onDismiss }) {
  return (
    <div
      className={`status-message status-message-${type}`}
      role={type === "error" ? "alert" : "status"}
      aria-live={type === "error" ? "assertive" : "polite"}
      aria-atomic="true"
    >
      <span className="status-message-icon">
        <Icon name={type === "success" ? "check" : "close"} size={17} />
      </span>
      <div className="status-message-content">
        {title && <strong>{title}</strong>}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          className="status-message-dismiss"
          type="button"
          aria-label="Dismiss message"
          onClick={onDismiss}
        >
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}