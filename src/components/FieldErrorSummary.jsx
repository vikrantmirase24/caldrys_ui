import { formatApiFieldName } from "../lib/apiError.js";

export function FieldErrorSummary({ errors, labels }) {
  const entries = Object.entries(errors || {});
  if (entries.length === 0) return null;

  return (
    <div className="field-error-summary" role="alert" aria-live="assertive">
      <strong>Please check these fields:</strong>
      <ul>
        {entries.map(([field, message]) => (
          <li key={field}>
            <span>{formatApiFieldName(field, labels)}:</span> {message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FieldError({ field, errors }) {
  const message = errors?.[field];
  if (!message) return null;
  return (
    <span className="field-error" id={`${field}-error`}>
      {message}
    </span>
  );
}