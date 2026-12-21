export function StatusBadge({ status }) {
  const normalizedStatus = String(status || "").trim().toLowerCase();
  const tone =
    normalizedStatus === "active"
      ? "active"
      : normalizedStatus === "inactive"
        ? "inactive"
        : normalizedStatus === "pending"
          ? "pending"
          : "other";

  return (
    <span className={`project-status-pill ${tone}`}>
      <span aria-hidden="true" />
      {status}
    </span>
  );
}