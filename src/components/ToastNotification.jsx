import { useEffect } from "react";
import { Icon } from "./Icon.jsx";

export function ToastNotification({
  type = "success",
  message,
  title,
  duration = 3500,
  onClose,
}) {
  useEffect(() => {
    if (!message || !duration || !onClose) return;
    const timer = window.setTimeout(() => onClose(), duration);
    return () => window.clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  return (
    <div className="global-toast-container" role={type === "error" ? "alert" : "status"} aria-live="polite">
      <div className={`status-message status-message-${type}`}>
        <span className="status-message-icon">
          <Icon name={type === "success" ? "check" : "close"} size={17} />
        </span>
        <div className="status-message-content">
          {title && <strong>{title}</strong>}
          <span>{message}</span>
        </div>
        {onClose && (
          <button
            className="status-message-dismiss"
            type="button"
            aria-label="Close notification"
            onClick={onClose}
          >
            <Icon name="close" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}