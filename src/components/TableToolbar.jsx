import { Icon } from "./Icon.jsx";

export function TableToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  onExport,
  exportDisabled = false,
  children,
}) {
  return (
    <div className="table-actions project-list-actions">
      <label className="table-search">
        <Icon name="search" size={16} />
        <input
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </label>

      {children}

      {onExport && (
        <button
          className="secondary-button export-button"
          type="button"
          onClick={onExport}
          disabled={exportDisabled}
        >
          <Icon name="download" size={16} /> Export
        </button>
      )}
    </div>
  );
}