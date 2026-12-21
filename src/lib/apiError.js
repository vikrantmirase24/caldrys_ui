function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getErrorText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(getErrorText).filter(Boolean).join(" ");
  if (isObject(value)) {
    if (typeof value.message === "string") return value.message;
    if (typeof value.detail === "string") return value.detail;
    return Object.entries(value)
      .map(([key, nestedValue]) => `${key}: ${getErrorText(nestedValue)}`)
      .filter((entry) => !entry.endsWith(": "))
      .join(" ");
  }
  return "";
}

export function parseApiError(responseBody) {
  let parsed;
  try {
    parsed = JSON.parse(responseBody);
  } catch {
    return { message: responseBody.trim(), fieldErrors: {} };
  }
  if (!isObject(parsed)) {
    return { message: getErrorText(parsed) || responseBody.trim(), fieldErrors: {} };
  }

  const rawFieldErrors = isObject(parsed.errors)
    ? parsed.errors
    : isObject(parsed.detail)
      ? parsed.detail
      : null;

  const fieldErrors = {};
  if (rawFieldErrors) {
    for (const [field, value] of Object.entries(rawFieldErrors)) {
      const message = getErrorText(value);
      if (message) fieldErrors[field] = message;
    }
  }

  const message = [
    parsed.message,
    parsed.error,
    typeof parsed.detail === "string" ? parsed.detail : null,
  ].find((value) => typeof value === "string" && Boolean(value.trim()));

  return {
    message:
      message ??
      (Object.keys(fieldErrors).length ? "Please correct the highlighted fields." : responseBody.trim()),
    fieldErrors,
  };
}

export function formatApiFieldName(field, labels = {}) {
  if (labels[field]) return labels[field];
  return field
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}