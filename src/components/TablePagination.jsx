import { Icon } from "./Icon.jsx";

export function TablePagination({
  totalItems,
  pageSize,
  currentPage,
  onPageChange,
  onPageSizeChange,
  itemLabel = "records",
  pageSizeOptions = [10, 25, 50, 100],
}) {
  const pageCount = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const firstItem = totalItems ? (safePage - 1) * pageSize + 1 : 0;
  const lastItem = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="table-footer project-table-footer">
      <p>
        Showing <strong>{firstItem}–{lastItem}</strong> of <strong>{totalItems}</strong> {itemLabel}
      </p>

      <div className="project-pagination-controls">
        <label className="project-page-size">
          <span>Page size</span>
          <span className="project-page-size-control">
            <select
              aria-label={`${itemLabel} per page`}
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <Icon name="chevron" size={13} />
          </span>
        </label>

        <div className="pagination" aria-label="Table pagination">
          <button
            type="button"
            aria-label="Previous page"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            ‹
          </button>
          <span>
            Page <strong>{safePage}</strong> of <strong>{pageCount}</strong>
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={safePage >= pageCount}
            onClick={() => onPageChange(safePage + 1)}
          >
            ›
          </button>
        </div>
      </div>
    </div>
  );
}